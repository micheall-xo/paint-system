import { Router } from 'express';
import { z } from 'zod';
import { authenticate, requireRole } from '../middleware/auth.middleware';
import { pool } from '../config/database';
import { createError } from '../middleware/error.middleware';
import ledgerService from '../services/ledger.service';

const router = Router();

router.use(authenticate);

router.post('/materials/containers', requireRole('admin', 'manager'), async (req: any, res, next) => {
  try {
    const schema = z.object({
      materialId: z.string().uuid(),
      containerCode: z.string().min(1),
      containerType: z.enum(['pigment', 'chemical']),
      lotNumber: z.string().optional(),
      quantity: z.coerce.number().positive(),
      unit: z.string().min(1),
      expiryDate: z.string().optional(),
    });
    const data = schema.parse(req.body);

    const materialResult = await pool.query(
      `SELECT id FROM materials WHERE id = $1 LIMIT 1`,
      [data.materialId]
    );
    if (materialResult.rows.length === 0) {
      return next(createError('Material not found', 404));
    }

    const result = await pool.query(
      `INSERT INTO material_containers
       (material_id, container_code, container_type, lot_number, initial_quantity, current_quantity, unit, expiry_date, created_by)
       VALUES ($1, $2, $3, $4, $5, $5, $6, $7, $8)
       RETURNING *`,
      [
        data.materialId,
        data.containerCode,
        data.containerType,
        data.lotNumber || null,
        data.quantity,
        data.unit,
        data.expiryDate || null,
        req.user.userId,
      ]
    );

    await ledgerService.createTransaction(
      'material_container_registered',
      'material_containers',
      result.rows[0].id,
      { containerCode: data.containerCode, materialId: data.materialId, quantity: data.quantity },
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

router.get('/materials/containers', requireRole('admin', 'manager', 'worker', 'technician', 'qc_technician'), async (req, res, next) => {
  try {
    const { search = '', status = '' } = req.query;
    const params: any[] = [];
    let paramCount = 1;
    let where = 'WHERE mc.is_active = true';

    if (search) {
      where += ` AND (mc.container_code ILIKE $${paramCount} OR m.name ILIKE $${paramCount})`;
      params.push(`%${search}%`);
      paramCount++;
    }
    if (status) {
      where += ` AND mc.status = $${paramCount}`;
      params.push(status);
      paramCount++;
    }

    const result = await pool.query(
      `SELECT mc.*, m.name as material_name, m.sku as material_sku
       FROM material_containers mc
       JOIN materials m ON m.id = mc.material_id
       ${where}
       ORDER BY mc.created_at DESC`,
      params
    );
    res.json(result.rows);
  } catch (error) {
    next(error);
  }
});

router.post('/materials/scan', requireRole('admin', 'manager', 'worker', 'technician', 'qc_technician'), async (req: any, res, next) => {
  const client = await pool.connect();
  try {
    const schema = z.object({
      scanCode: z.string().min(1),
      batchId: z.string().uuid(),
      quantityUsed: z.coerce.number().positive().optional(),
      notes: z.string().optional(),
    });
    const data = schema.parse(req.body);

    const containerResult = await client.query(
      `SELECT mc.*, m.id as material_id, m.name as material_name, m.sku as material_sku,
              m.current_stock, m.unit as material_unit
       FROM material_containers mc
       JOIN materials m ON m.id = mc.material_id
       WHERE mc.container_code = $1 AND mc.is_active = true
       LIMIT 1`,
      [data.scanCode]
    );
    if (containerResult.rows.length === 0) {
      return next(createError('Material container not found for this scan code', 404));
    }
    const container = containerResult.rows[0];

    const batchResult = await client.query(
      `SELECT id, batch_number, assigned_worker_id, formula_id
       FROM production_batches
       WHERE id = $1
       LIMIT 1`,
      [data.batchId]
    );
    if (batchResult.rows.length === 0) {
      return next(createError('Batch not found', 404));
    }
    const batch = batchResult.rows[0];

    if (req.user.role === 'worker' && batch.assigned_worker_id && batch.assigned_worker_id !== req.user.userId) {
      return next(createError('You are not assigned to this batch', 403));
    }

    if (!batch.formula_id) {
      return next(createError('Batch has no formula configured for ingredient verification', 400));
    }

    const formulaResult = await client.query(
      `SELECT ingredients FROM paint_formulas WHERE id = $1 LIMIT 1`,
      [batch.formula_id]
    );
    if (formulaResult.rows.length === 0) {
      return next(createError('Batch formula not found', 404));
    }

    const ingredients = Array.isArray(formulaResult.rows[0].ingredients)
      ? formulaResult.rows[0].ingredients
      : [];
    const formulaIngredient = ingredients.find(
      (item: any) => String(item?.materialId || '') === String(container.material_id)
    );

    if (!formulaIngredient) {
      await client.query(
        `INSERT INTO material_scan_logs
         (batch_id, material_id, container_id, scanned_by, scan_code, quantity_used, unit, is_formula_match, notes)
         VALUES ($1, $2, $3, $4, $5, $6, $7, false, $8)`,
        [
          batch.id,
          container.material_id,
          container.id,
          req.user.userId,
          data.scanCode,
          data.quantityUsed || 1,
          container.unit,
          'Scanned material does not exist in batch formula',
        ]
      );

      return res.status(400).json({
        error: 'Scanned material does not match the batch formula',
        batchId: batch.id,
        scannedMaterialId: container.material_id,
        expectedMaterialIds: ingredients.map((item: any) => item?.materialId).filter(Boolean),
      });
    }

    const expectedUnit = formulaIngredient?.unit ? String(formulaIngredient.unit) : null;
    if (expectedUnit && expectedUnit !== container.unit) {
      return next(
        createError(
          `Unit mismatch. Formula expects ${expectedUnit}, scanned container unit is ${container.unit}`,
          400
        )
      );
    }

    const quantityUsed =
      data.quantityUsed ??
      (Number(formulaIngredient?.quantity) > 0 ? Number(formulaIngredient.quantity) : 1);

    if (Number(container.current_quantity) < quantityUsed) {
      return next(createError('Container quantity is insufficient for requested usage', 400));
    }
    if (Number(container.current_stock) < quantityUsed) {
      return next(createError('Material stock is insufficient', 400));
    }

    await client.query('BEGIN');

    const usageResult = await client.query(
      `INSERT INTO batch_materials (batch_id, material_id, quantity_used, unit)
       VALUES ($1, $2, $3, $4)
       RETURNING *`,
      [batch.id, container.material_id, quantityUsed, container.unit]
    );

    const stockResult = await client.query(
      `UPDATE materials
       SET current_stock = current_stock - $1, updated_at = NOW()
       WHERE id = $2
       RETURNING current_stock`,
      [quantityUsed, container.material_id]
    );

    const containerUpdate = await client.query(
      `UPDATE material_containers
       SET current_quantity = current_quantity - $1,
           status = CASE
             WHEN current_quantity - $1 <= 0 THEN 'depleted'
             ELSE 'in_use'
           END,
           updated_at = NOW()
       WHERE id = $2
       RETURNING *`,
      [quantityUsed, container.id]
    );

    const scanLog = await client.query(
      `INSERT INTO material_scan_logs
       (batch_id, material_id, container_id, scanned_by, scan_code, quantity_used, unit, is_formula_match, notes)
       VALUES ($1, $2, $3, $4, $5, $6, $7, true, $8)
       RETURNING *`,
      [
        batch.id,
        container.material_id,
        container.id,
        req.user.userId,
        data.scanCode,
        quantityUsed,
        container.unit,
        data.notes || null,
      ]
    );

    await client.query(
      `INSERT INTO inventory_movements (batch_id, movement_type, quantity, scanned_by, notes)
       VALUES ($1, 'out', $2, $3, $4)`,
      [
        batch.id,
        quantityUsed,
        req.user.userId,
        `Material scan ${data.scanCode} verified and deducted`,
      ]
    );

    await client.query('COMMIT');

    await ledgerService.createTransaction(
      'material_scanned',
      'material_scan_logs',
      scanLog.rows[0].id,
      {
        batchId: batch.id,
        containerCode: data.scanCode,
        materialId: container.material_id,
        quantityUsed,
      },
      req.user.userId
    );

    res.status(201).json({
      verified: true,
      batchId: batch.id,
      batchNumber: batch.batch_number,
      formulaIngredient,
      deductedQuantity: quantityUsed,
      material: {
        id: container.material_id,
        name: container.material_name,
        sku: container.material_sku,
        unit: container.material_unit,
        remainingStock: Number(stockResult.rows[0]?.current_stock || 0),
      },
      container: {
        id: containerUpdate.rows[0].id,
        code: containerUpdate.rows[0].container_code,
        remainingQuantity: Number(containerUpdate.rows[0].current_quantity || 0),
        status: containerUpdate.rows[0].status,
      },
      usage: usageResult.rows[0],
      scanLog: scanLog.rows[0],
    });
  } catch (error) {
    try {
      await client.query('ROLLBACK');
    } catch {
      // ignore rollback errors
    }
    if (error instanceof z.ZodError) {
      return next(createError(error.errors[0].message, 400));
    }
    next(error);
  } finally {
    client.release();
  }
});

router.get('/materials/scan-logs/:batchId', requireRole('admin', 'manager', 'worker', 'technician', 'qc_technician'), async (req, res, next) => {
  try {
    const result = await pool.query(
      `SELECT msl.*, m.name as material_name, mc.container_code,
              u.first_name || ' ' || u.last_name as scanned_by_name
       FROM material_scan_logs msl
       JOIN materials m ON m.id = msl.material_id
       LEFT JOIN material_containers mc ON mc.id = msl.container_id
       LEFT JOIN users u ON u.id = msl.scanned_by
       WHERE msl.batch_id = $1
       ORDER BY msl.scan_timestamp DESC`,
      [req.params.batchId]
    );
    res.json(result.rows);
  } catch (error) {
    next(error);
  }
});

router.post('/equipment/register', requireRole('admin', 'manager'), async (req: any, res, next) => {
  try {
    const schema = z.object({
      assetCode: z.string().min(1),
      machineName: z.string().min(1),
      machineType: z.string().optional(),
      location: z.string().optional(),
      status: z.enum(['active', 'maintenance_due', 'out_of_service']).optional(),
      lastServiceDate: z.string().optional(),
      nextServiceDate: z.string().optional(),
    });
    const data = schema.parse(req.body);

    const result = await pool.query(
      `INSERT INTO equipment_assets
       (asset_code, machine_name, machine_type, location, status, last_service_date, next_service_date, created_by)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
       RETURNING *`,
      [
        data.assetCode,
        data.machineName,
        data.machineType || null,
        data.location || null,
        data.status || 'active',
        data.lastServiceDate || null,
        data.nextServiceDate || null,
        req.user.userId,
      ]
    );

    await ledgerService.createTransaction(
      'equipment_registered',
      'equipment_assets',
      result.rows[0].id,
      { assetCode: data.assetCode, machineName: data.machineName },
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

router.post('/equipment/scan', requireRole('admin', 'manager', 'worker', 'technician', 'qc_technician'), async (req, res, next) => {
  try {
    const schema = z.object({
      scanCode: z.string().min(1),
    });
    const data = schema.parse(req.body);

    const equipmentResult = await pool.query(
      `SELECT * FROM equipment_assets WHERE asset_code = $1 LIMIT 1`,
      [data.scanCode]
    );
    if (equipmentResult.rows.length === 0) {
      return next(createError('Equipment not found for this scan code', 404));
    }
    const equipment = equipmentResult.rows[0];

    const historyResult = await pool.query(
      `SELECT eml.*, u.first_name || ' ' || u.last_name as performed_by_name
       FROM equipment_maintenance_logs eml
       LEFT JOIN users u ON u.id = eml.performed_by
       WHERE eml.equipment_id = $1
       ORDER BY eml.performed_at DESC
       LIMIT 20`,
      [equipment.id]
    );

    res.json({
      equipment,
      maintenanceHistory: historyResult.rows,
      lastServiceDate: equipment.last_service_date,
      nextServiceDate: equipment.next_service_date,
    });
  } catch (error) {
    if (error instanceof z.ZodError) {
      return next(createError(error.errors[0].message, 400));
    }
    next(error);
  }
});

router.get('/equipment/:id/history', requireRole('admin', 'manager', 'worker', 'technician', 'qc_technician'), async (req, res, next) => {
  try {
    const historyResult = await pool.query(
      `SELECT eml.*, u.first_name || ' ' || u.last_name as performed_by_name
       FROM equipment_maintenance_logs eml
       LEFT JOIN users u ON u.id = eml.performed_by
       WHERE eml.equipment_id = $1
       ORDER BY eml.performed_at DESC`,
      [req.params.id]
    );
    res.json(historyResult.rows);
  } catch (error) {
    next(error);
  }
});

router.post('/equipment/:id/maintenance', requireRole('admin', 'manager', 'worker', 'technician', 'qc_technician'), async (req: any, res, next) => {
  try {
    const schema = z.object({
      operationType: z.string().min(1),
      description: z.string().min(1),
      serviceDate: z.string().optional(),
      nextServiceDate: z.string().optional(),
      notes: z.string().optional(),
    });
    const data = schema.parse(req.body);

    const equipmentResult = await pool.query(
      `SELECT id FROM equipment_assets WHERE id = $1 LIMIT 1`,
      [req.params.id]
    );
    if (equipmentResult.rows.length === 0) {
      return next(createError('Equipment not found', 404));
    }

    const maintenance = await pool.query(
      `INSERT INTO equipment_maintenance_logs
       (equipment_id, performed_by, operation_type, description, performed_at, next_service_date, notes)
       VALUES ($1, $2, $3, $4, COALESCE($5::timestamptz, NOW()), $6, $7)
       RETURNING *`,
      [
        req.params.id,
        req.user.userId,
        data.operationType,
        data.description,
        data.serviceDate || null,
        data.nextServiceDate || null,
        data.notes || null,
      ]
    );

    const updatedEquipment = await pool.query(
      `UPDATE equipment_assets
       SET last_service_date = COALESCE($1::date, CURRENT_DATE),
           next_service_date = $2,
           status = CASE
             WHEN $2::date IS NOT NULL AND $2::date < CURRENT_DATE THEN 'maintenance_due'
             ELSE 'active'
           END,
           updated_at = NOW()
       WHERE id = $3
       RETURNING *`,
      [data.serviceDate || null, data.nextServiceDate || null, req.params.id]
    );

    await ledgerService.createTransaction(
      'equipment_maintenance_recorded',
      'equipment_maintenance_logs',
      maintenance.rows[0].id,
      {
        equipmentId: req.params.id,
        operationType: data.operationType,
        nextServiceDate: data.nextServiceDate || null,
      },
      req.user.userId
    );

    res.status(201).json({
      maintenance: maintenance.rows[0],
      equipment: updatedEquipment.rows[0],
    });
  } catch (error) {
    if (error instanceof z.ZodError) {
      return next(createError(error.errors[0].message, 400));
    }
    next(error);
  }
});

export default router;
