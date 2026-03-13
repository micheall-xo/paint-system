import { Router } from 'express';
import { z } from 'zod';
import { authenticate, requireRole } from '../middleware/auth.middleware';
import { pool } from '../config/database';
import { createError } from '../middleware/error.middleware';
import ledgerService from '../services/ledger.service';

const router = Router();

const statusSchema = z.enum([
  'pending',
  'mixing',
  'testing',
  'packaging',
  'in_progress',
  'completed',
  'approved',
  'rejected',
]);

router.use(authenticate);

router.post('/attendance/clock-in', requireRole('worker', 'driver', 'technician', 'qc_technician'), async (req: any, res, next) => {
  try {
    const schema = z.object({
      rfidTagUid: z.string().min(1).optional(),
      gateLocation: z.string().min(1),
    });
    const data = schema.parse(req.body);

    const openAttendance = await pool.query(
      `SELECT id FROM attendance_logs
       WHERE user_id = $1 AND clock_out IS NULL
       ORDER BY clock_in DESC LIMIT 1`,
      [req.user.userId]
    );

    if (openAttendance.rows.length > 0) {
      return next(createError('You already have an open clock-in session', 409));
    }

    const userResult = await pool.query(
      `SELECT rfid_tag_uid, shift_start FROM users WHERE id = $1 LIMIT 1`,
      [req.user.userId]
    );
    const user = userResult.rows[0];

    if (user?.rfid_tag_uid && data.rfidTagUid && user.rfid_tag_uid !== data.rfidTagUid) {
      return next(createError('RFID tag does not match your account', 400));
    }

    const graceMinutes = Number(process.env.ATTENDANCE_LATE_GRACE_MINUTES || 5);
    let lateFlag = false;
    if (user?.shift_start) {
      const [shiftHour, shiftMinute] = String(user.shift_start).split(':').map((v: string) => Number(v));
      const now = new Date();
      const nowMinutes = now.getHours() * 60 + now.getMinutes();
      const shiftMinutes = shiftHour * 60 + shiftMinute + graceMinutes;
      lateFlag = nowMinutes > shiftMinutes;
    }

    const result = await pool.query(
      `INSERT INTO attendance_logs (user_id, rfid_tag_uid, clock_in, gate_location, late_flag)
       VALUES ($1, $2, NOW(), $3, $4)
       RETURNING *`,
      [req.user.userId, data.rfidTagUid || user?.rfid_tag_uid || null, data.gateLocation, lateFlag]
    );

    await ledgerService.createTransaction(
      'attendance_clock_in',
      'attendance_logs',
      result.rows[0].id,
      { gateLocation: data.gateLocation, lateFlag },
      req.user.userId
    );

    res.status(201).json(result.rows[0]);
  } catch (error) {
    if (error instanceof z.ZodError) {
      return next(createError(error.errors[0].message, 400));
    }
    next(error);
  }
});

router.post('/attendance/clock-out', requireRole('worker', 'driver', 'technician', 'qc_technician'), async (req: any, res, next) => {
  try {
    const openAttendance = await pool.query(
      `SELECT id, clock_in FROM attendance_logs
       WHERE user_id = $1 AND clock_out IS NULL
       ORDER BY clock_in DESC LIMIT 1`,
      [req.user.userId]
    );

    if (openAttendance.rows.length === 0) {
      return next(createError('No open clock-in session found', 404));
    }

    const attendanceId = openAttendance.rows[0].id;
    const result = await pool.query(
      `UPDATE attendance_logs
       SET clock_out = NOW(),
           worked_minutes = GREATEST(FLOOR(EXTRACT(EPOCH FROM (NOW() - clock_in)) / 60)::INTEGER, 0)
       WHERE id = $1
       RETURNING *`,
      [attendanceId]
    );

    await ledgerService.createTransaction(
      'attendance_clock_out',
      'attendance_logs',
      attendanceId,
      { workedMinutes: result.rows[0].worked_minutes },
      req.user.userId
    );

    res.json(result.rows[0]);
  } catch (error) {
    next(error);
  }
});

router.post('/attendance/zone-entry', requireRole('worker', 'driver', 'technician', 'qc_technician'), async (req: any, res, next) => {
  try {
    const schema = z.object({
      zoneName: z.enum(['mixing_room', 'warehouse', 'loading_dock']),
    });
    const data = schema.parse(req.body);

    const result = await pool.query(
      `INSERT INTO worker_zone_logs (user_id, zone_name)
       VALUES ($1, $2)
       RETURNING *`,
      [req.user.userId, data.zoneName]
    );

    await ledgerService.createTransaction(
      'zone_entry',
      'worker_zone_logs',
      result.rows[0].id,
      { zoneName: data.zoneName },
      req.user.userId
    );

    res.status(201).json(result.rows[0]);
  } catch (error) {
    if (error instanceof z.ZodError) {
      return next(createError(error.errors[0].message, 400));
    }
    next(error);
  }
});

router.get('/attendance/me', requireRole('worker', 'driver', 'technician', 'qc_technician'), async (req: any, res, next) => {
  try {
    const logs = await pool.query(
      `SELECT * FROM attendance_logs
       WHERE user_id = $1
       ORDER BY created_at DESC
       LIMIT 30`,
      [req.user.userId]
    );

    const workedToday = await pool.query(
      `SELECT COALESCE(SUM(worked_minutes), 0) AS worked_minutes_today
       FROM attendance_logs
       WHERE user_id = $1 AND clock_in::date = CURRENT_DATE`,
      [req.user.userId]
    );

    res.json({
      workedMinutesToday: Number(workedToday.rows[0]?.worked_minutes_today || 0),
      logs: logs.rows,
    });
  } catch (error) {
    next(error);
  }
});

router.get('/attendance/alerts', requireRole('admin', 'manager'), async (req, res, next) => {
  try {
    const graceMinutes = Number(process.env.ATTENDANCE_LATE_GRACE_MINUTES || 5);

    const lateEntries = await pool.query(
      `SELECT a.id, a.user_id, a.clock_in, a.gate_location, a.late_flag,
              u.first_name, u.last_name, u.email
       FROM attendance_logs a
       JOIN users u ON u.id = a.user_id
       WHERE a.clock_in::date = CURRENT_DATE
         AND a.late_flag = true
       ORDER BY a.clock_in DESC`
    );

    const missingClockIn = await pool.query(
      `SELECT u.id, u.first_name, u.last_name, u.email, u.shift_start
       FROM users u
       WHERE u.role IN ('worker', 'driver', 'technician', 'qc_technician')
         AND u.is_active = true
         AND u.shift_start IS NOT NULL
         AND LOCALTIME > (u.shift_start + make_interval(mins => $1::integer))
         AND NOT EXISTS (
           SELECT 1
           FROM attendance_logs a
           WHERE a.user_id = u.id
             AND a.clock_in::date = CURRENT_DATE
         )`,
      [graceMinutes]
    );

    res.json({
      lateEntries: lateEntries.rows,
      missingClockIn: missingClockIn.rows,
    });
  } catch (error) {
    next(error);
  }
});

router.get('/formulas', requireRole('admin', 'manager', 'worker', 'technician', 'qc_technician'), async (req, res, next) => {
  try {
    const result = await pool.query(
      `SELECT *
       FROM paint_formulas
       ORDER BY created_at DESC`
    );
    res.json(result.rows);
  } catch (error) {
    next(error);
  }
});

router.put('/formulas/:id', requireRole('admin', 'manager', 'technician', 'qc_technician'), async (req: any, res, next) => {
  try {
    const schema = z.object({
      formulaCode: z.string().min(1).optional(),
      name: z.string().min(1).optional(),
      ingredients: z.array(z.object({
        materialId: z.string().uuid(),
        quantity: z.number().positive(),
        unit: z.string().min(1),
      })).min(1).optional(),
      notes: z.string().optional(),
    });
    const data = schema.parse(req.body);

    const updates: string[] = [];
    const params: any[] = [];
    let paramCount = 1;

    if (data.formulaCode !== undefined) {
      updates.push(`formula_code = $${paramCount++}`);
      params.push(data.formulaCode);
    }
    if (data.name !== undefined) {
      updates.push(`name = $${paramCount++}`);
      params.push(data.name);
    }
    if (data.ingredients !== undefined) {
      updates.push(`ingredients = $${paramCount++}::jsonb`);
      params.push(JSON.stringify(data.ingredients));
    }
    if (data.notes !== undefined) {
      updates.push(`notes = $${paramCount++}`);
      params.push(data.notes || null);
    }

    if (updates.length === 0) {
      return next(createError('No fields to update', 400));
    }

    updates.push('updated_at = NOW()');
    params.push(req.params.id);

    const result = await pool.query(
      `UPDATE paint_formulas
       SET ${updates.join(', ')}
       WHERE id = $${paramCount}
       RETURNING *`,
      params
    );

    if (result.rows.length === 0) {
      return next(createError('Formula not found', 404));
    }

    await ledgerService.createTransaction(
      'formula_updated',
      'paint_formulas',
      req.params.id,
      { updatedFields: Object.keys(data) },
      req.user.userId
    );

    res.json(result.rows[0]);
  } catch (error) {
    if (error instanceof z.ZodError) {
      return next(createError(error.errors[0].message, 400));
    }
    next(error);
  }
});

router.get('/batches', requireRole('admin', 'manager', 'worker', 'technician', 'qc_technician'), async (req: any, res, next) => {
  try {
    const { mine = 'false', limit = 100 } = req.query;
    const params: any[] = [];
    let where = '';
    if (mine === 'true' && req.user.role === 'worker') {
      where = 'WHERE b.assigned_worker_id = $1';
      params.push(req.user.userId);
    }
    params.push(Number(limit));

    const result = await pool.query(
      `SELECT b.*,
              p.name as product_name,
              p.sku as product_sku,
              f.formula_code,
              f.name as formula_name,
              u.first_name || ' ' || u.last_name as worker_name
       FROM production_batches b
       JOIN paint_products p ON p.id = b.product_id
       LEFT JOIN paint_formulas f ON f.id = b.formula_id
       LEFT JOIN users u ON u.id = b.assigned_worker_id
       ${where}
       ORDER BY b.created_at DESC
       LIMIT $${params.length}`,
      params
    );

    res.json(result.rows);
  } catch (error) {
    next(error);
  }
});

router.get('/qc/batches', requireRole('admin', 'manager', 'technician', 'qc_technician'), async (req, res, next) => {
  try {
    const { qcStatus, status, limit = 100 } = req.query;

    const result = await pool.query(
      `SELECT b.*,
              p.name as product_name,
              p.sku as product_sku,
              worker.first_name || ' ' || worker.last_name as worker_name,
              latest_test.id as latest_qc_test_id,
              latest_test.viscosity as latest_viscosity,
              latest_test.density as latest_density,
              latest_test.color_accuracy as latest_color_accuracy,
              latest_test.status as latest_qc_result,
              latest_test.remarks as latest_qc_remarks,
              latest_test.tested_at as latest_qc_tested_at,
              tester.first_name || ' ' || tester.last_name as latest_qc_tested_by,
              COALESCE(test_counts.total_tests, 0) as qc_test_count
       FROM production_batches b
       JOIN paint_products p ON p.id = b.product_id
       LEFT JOIN users worker ON worker.id = b.assigned_worker_id
       LEFT JOIN LATERAL (
         SELECT q.*
         FROM qc_tests q
         WHERE q.batch_id = b.id
         ORDER BY q.tested_at DESC
         LIMIT 1
       ) latest_test ON true
       LEFT JOIN users tester ON tester.id = latest_test.tested_by
       LEFT JOIN LATERAL (
         SELECT COUNT(*)::INTEGER as total_tests
         FROM qc_tests q
         WHERE q.batch_id = b.id
       ) test_counts ON true
       WHERE ($1::text IS NULL OR b.qc_status = $1)
         AND ($2::text IS NULL OR b.status = $2)
       ORDER BY
         CASE b.qc_status
           WHEN 'pending' THEN 0
           WHEN 'rejected' THEN 1
           ELSE 2
         END,
         CASE b.status
           WHEN 'testing' THEN 0
           WHEN 'packaging' THEN 1
           WHEN 'completed' THEN 2
           ELSE 3
         END,
         COALESCE(latest_test.tested_at, b.updated_at, b.created_at) DESC
       LIMIT $3`,
      [qcStatus || null, status || null, Number(limit)]
    );

    res.json(result.rows);
  } catch (error) {
    next(error);
  }
});

router.get('/batches/:id/details', requireRole('admin', 'manager', 'worker', 'technician', 'qc_technician'), async (req, res, next) => {
  try {
    const batchResult = await pool.query(
      `SELECT b.*,
              p.name as product_name,
              p.sku as product_sku,
              f.formula_code,
              f.name as formula_name,
              f.ingredients as formula_ingredients,
              u.first_name || ' ' || u.last_name as worker_name
       FROM production_batches b
       JOIN paint_products p ON p.id = b.product_id
       LEFT JOIN paint_formulas f ON f.id = b.formula_id
       LEFT JOIN users u ON u.id = b.assigned_worker_id
       WHERE b.id = $1
       LIMIT 1`,
      [req.params.id]
    );
    if (batchResult.rows.length === 0) {
      return next(createError('Batch not found', 404));
    }

    const materialsResult = await pool.query(
      `SELECT bm.id, bm.material_id, bm.quantity_used, bm.unit, bm.created_at,
              m.name as material_name, m.sku as material_sku
       FROM batch_materials bm
       JOIN materials m ON m.id = bm.material_id
       WHERE bm.batch_id = $1
       ORDER BY bm.created_at DESC`,
      [req.params.id]
    );

    const correctionsResult = await pool.query(
      `SELECT bc.*,
              u.first_name || ' ' || u.last_name as corrected_by_name
       FROM batch_corrections bc
       LEFT JOIN users u ON u.id = bc.corrected_by
       WHERE bc.batch_id = $1
       ORDER BY bc.created_at DESC`,
      [req.params.id]
    );

    const qcTestsResult = await pool.query(
      `SELECT q.*,
              tester.first_name || ' ' || tester.last_name as tested_by_name
       FROM qc_tests q
       LEFT JOIN users tester ON tester.id = q.tested_by
       WHERE q.batch_id = $1
       ORDER BY q.tested_at DESC`,
      [req.params.id]
    );

    res.json({
      batch: batchResult.rows[0],
      materialsUsed: materialsResult.rows,
      corrections: correctionsResult.rows,
      qcTests: qcTestsResult.rows,
      latestQcTest: qcTestsResult.rows[0] || null,
    });
  } catch (error) {
    next(error);
  }
});

router.post('/formulas', requireRole('admin', 'manager', 'technician', 'qc_technician'), async (req: any, res, next) => {
  try {
    const schema = z.object({
      formulaCode: z.string().min(1),
      name: z.string().min(1),
      ingredients: z.array(z.object({
        materialId: z.string().uuid(),
        quantity: z.number().positive(),
        unit: z.string().min(1),
      })).min(1),
      notes: z.string().optional(),
    });
    const data = schema.parse(req.body);

    const result = await pool.query(
      `INSERT INTO paint_formulas (formula_code, name, ingredients, notes, created_by)
       VALUES ($1, $2, $3::jsonb, $4, $5)
       RETURNING *`,
      [data.formulaCode, data.name, JSON.stringify(data.ingredients), data.notes || null, req.user.userId]
    );

    await ledgerService.createTransaction(
      'formula_created',
      'paint_formulas',
      result.rows[0].id,
      { formulaCode: data.formulaCode, name: data.name },
      req.user.userId
    );

    res.status(201).json(result.rows[0]);
  } catch (error) {
    if (error instanceof z.ZodError) {
      return next(createError(error.errors[0].message, 400));
    }
    next(error);
  }
});

router.post('/batches/:id/qc-tests', requireRole('admin', 'manager', 'technician', 'qc_technician'), async (req: any, res, next) => {
  try {
    const schema = z.object({
      viscosity: z.number().positive(),
      density: z.number().positive(),
      colorAccuracy: z.number().min(0).max(100),
      status: z.enum(['pending', 'approved', 'rejected']),
      remarks: z.string().optional(),
    });
    const data = schema.parse(req.body);

    const batchResult = await pool.query(
      'SELECT id FROM production_batches WHERE id = $1 LIMIT 1',
      [req.params.id]
    );
    if (batchResult.rows.length === 0) {
      return next(createError('Batch not found', 404));
    }

    const testResult = await pool.query(
      `INSERT INTO qc_tests (batch_id, tested_by, viscosity, density, color_accuracy, status, remarks)
       VALUES ($1, $2, $3, $4, $5, $6, $7)
       RETURNING *`,
      [req.params.id, req.user.userId, data.viscosity, data.density, data.colorAccuracy, data.status, data.remarks || null]
    );

    await pool.query(
      `UPDATE production_batches
       SET qc_status = $1,
           status = CASE
             WHEN $1 = 'approved' AND status = 'testing' THEN 'testing'
             WHEN $1 = 'rejected' THEN 'testing'
             ELSE status
           END,
           updated_at = NOW()
       WHERE id = $2`,
      [data.status, req.params.id]
    );

    await ledgerService.createTransaction(
      'qc_test_recorded',
      'qc_tests',
      testResult.rows[0].id,
      { batchId: req.params.id, status: data.status },
      req.user.userId
    );

    res.status(201).json(testResult.rows[0]);
  } catch (error) {
    if (error instanceof z.ZodError) {
      return next(createError(error.errors[0].message, 400));
    }
    next(error);
  }
});

router.get('/batches/:id/qc-tests', requireRole('admin', 'manager', 'worker', 'technician', 'qc_technician'), async (req, res, next) => {
  try {
    const batchResult = await pool.query(
      'SELECT id, batch_number, qc_status, status FROM production_batches WHERE id = $1 LIMIT 1',
      [req.params.id]
    );

    if (batchResult.rows.length === 0) {
      return next(createError('Batch not found', 404));
    }

    const result = await pool.query(
      `SELECT q.*,
              tester.first_name || ' ' || tester.last_name as tested_by_name
       FROM qc_tests q
       LEFT JOIN users tester ON tester.id = q.tested_by
       WHERE q.batch_id = $1
       ORDER BY q.tested_at DESC`,
      [req.params.id]
    );

    res.json({
      batch: batchResult.rows[0],
      tests: result.rows,
    });
  } catch (error) {
    next(error);
  }
});

router.put('/batches/:id/status', requireRole('admin', 'manager', 'worker', 'technician', 'qc_technician'), async (req: any, res, next) => {
  try {
    const schema = z.object({
      status: statusSchema.optional(),
      plannedOutput: z.number().nonnegative().optional(),
      actualOutput: z.number().nonnegative().optional(),
      productionStartAt: z.string().datetime().optional(),
      productionEndAt: z.string().datetime().optional(),
    });
    const data = schema.parse(req.body);

    const batchResult = await pool.query(
      `SELECT id, status, qc_status, planned_output, actual_output
       FROM production_batches
       WHERE id = $1
       LIMIT 1`,
      [req.params.id]
    );

    if (batchResult.rows.length === 0) {
      return next(createError('Batch not found', 404));
    }
    const batch = batchResult.rows[0];

    if (data.status === 'packaging' && batch.qc_status !== 'approved') {
      return next(createError('Packaging cannot start before QC approval', 400));
    }
    if (data.status === 'completed' && batch.status !== 'packaging') {
      return next(createError('Batch must be in packaging status before completion', 400));
    }

    const resolvedProductionEndAt =
      data.status === 'completed' && !data.productionEndAt
        ? new Date().toISOString()
        : data.productionEndAt;

    const nextPlanned = data.plannedOutput ?? Number(batch.planned_output || 0);
    const nextActual = data.actualOutput ?? Number(batch.actual_output || 0);
    const waste = Math.max(nextPlanned - nextActual, 0);

    const updates: string[] = [];
    const params: any[] = [];
    let paramCount = 1;

    if (data.status) {
      updates.push(`status = $${paramCount++}`);
      params.push(data.status);
    }
    if (data.plannedOutput !== undefined) {
      updates.push(`planned_output = $${paramCount++}`);
      params.push(data.plannedOutput);
    }
    if (data.actualOutput !== undefined) {
      updates.push(`actual_output = $${paramCount++}`);
      params.push(data.actualOutput);
    }
    if (data.productionStartAt) {
      updates.push(`production_start_at = $${paramCount++}`);
      params.push(data.productionStartAt);
    }
    if (resolvedProductionEndAt) {
      updates.push(`production_end_at = $${paramCount++}`);
      params.push(resolvedProductionEndAt);
    }

    updates.push(`waste_quantity = $${paramCount++}`);
    params.push(waste);
    updates.push(`updated_at = NOW()`);

    params.push(req.params.id);
    const result = await pool.query(
      `UPDATE production_batches
       SET ${updates.join(', ')}
       WHERE id = $${paramCount}
       RETURNING *`,
      params
    );

    await ledgerService.createTransaction(
      'batch_status_updated',
      'production_batches',
      req.params.id,
      {
        status: data.status || batch.status,
        plannedOutput: nextPlanned,
        actualOutput: nextActual,
        waste,
      },
      req.user.userId
    );

    res.json({
      batch: result.rows[0],
      wasteAnalysis: {
        plannedOutput: nextPlanned,
        actualOutput: nextActual,
        wasteQuantity: waste,
        wasteDetected: waste > 0,
      },
    });
  } catch (error) {
    if (error instanceof z.ZodError) {
      return next(createError(error.errors[0].message, 400));
    }
    next(error);
  }
});

router.post('/batches/:id/corrections', requireRole('admin', 'manager', 'worker', 'technician', 'qc_technician'), async (req: any, res, next) => {
  try {
    const schema = z.object({
      reason: z.string().min(1),
      correctionData: z.record(z.any()).optional(),
      nextStatus: z.enum(['mixing', 'testing', 'packaging', 'completed']).default('mixing'),
      resetQcStatus: z.boolean().default(true),
    });
    const data = schema.parse(req.body);

    const batchResult = await pool.query(
      `SELECT id, status, qc_status
       FROM production_batches
       WHERE id = $1
       LIMIT 1`,
      [req.params.id]
    );
    if (batchResult.rows.length === 0) {
      return next(createError('Batch not found', 404));
    }
    const batch = batchResult.rows[0];

    if (batch.qc_status !== 'rejected' && req.user.role === 'worker') {
      return next(createError('Worker corrections are allowed only for QC rejected batches', 400));
    }

    const correctionResult = await pool.query(
      `INSERT INTO batch_corrections
       (batch_id, corrected_by, reason, correction_data, previous_status, next_status, previous_qc_status, next_qc_status)
       VALUES ($1, $2, $3, $4::jsonb, $5, $6, $7, $8)
       RETURNING *`,
      [
        req.params.id,
        req.user.userId,
        data.reason,
        JSON.stringify(data.correctionData || {}),
        batch.status,
        data.nextStatus,
        batch.qc_status,
        data.resetQcStatus ? 'pending' : batch.qc_status,
      ]
    );

    const updateResult = await pool.query(
      `UPDATE production_batches
       SET status = $1,
           qc_status = $2,
           updated_at = NOW()
       WHERE id = $3
       RETURNING *`,
      [
        data.nextStatus,
        data.resetQcStatus ? 'pending' : batch.qc_status,
        req.params.id,
      ]
    );

    await ledgerService.createTransaction(
      'batch_correction_recorded',
      'batch_corrections',
      correctionResult.rows[0].id,
      {
        batchId: req.params.id,
        previousStatus: batch.status,
        nextStatus: data.nextStatus,
        resetQcStatus: data.resetQcStatus,
      },
      req.user.userId
    );

    res.status(201).json({
      correction: correctionResult.rows[0],
      batch: updateResult.rows[0],
    });
  } catch (error) {
    if (error instanceof z.ZodError) {
      return next(createError(error.errors[0].message, 400));
    }
    next(error);
  }
});

router.get('/batches/:id/corrections', requireRole('admin', 'manager', 'worker', 'technician', 'qc_technician'), async (req, res, next) => {
  try {
    const result = await pool.query(
      `SELECT bc.*,
              u.first_name || ' ' || u.last_name as corrected_by_name
       FROM batch_corrections bc
       LEFT JOIN users u ON u.id = bc.corrected_by
       WHERE bc.batch_id = $1
       ORDER BY bc.created_at DESC`,
      [req.params.id]
    );
    res.json(result.rows);
  } catch (error) {
    next(error);
  }
});

router.get('/batches/:id/waste', requireRole('admin', 'manager', 'worker', 'technician', 'qc_technician'), async (req, res, next) => {
  try {
    const result = await pool.query(
      `SELECT id, batch_number, planned_output, actual_output, waste_quantity
       FROM production_batches
       WHERE id = $1
       LIMIT 1`,
      [req.params.id]
    );

    if (result.rows.length === 0) {
      return next(createError('Batch not found', 404));
    }

    const row = result.rows[0];
    res.json({
      batchId: row.id,
      batchNumber: row.batch_number,
      plannedOutput: Number(row.planned_output || 0),
      actualOutput: Number(row.actual_output || 0),
      wasteQuantity: Number(row.waste_quantity || 0),
      wasteDetected: Number(row.waste_quantity || 0) > 0,
    });
  } catch (error) {
    next(error);
  }
});

export default router;
