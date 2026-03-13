import { Router } from 'express';
import { authenticate, requireRole } from '../middleware/auth.middleware';
import { pool } from '../config/database';
import { createError } from '../middleware/error.middleware';
import ledgerService from '../services/ledger.service';
import notificationService from '../services/notification.service';

const router = Router();

router.use(authenticate);
router.use(requireRole('worker'));

// Worker summary stats
router.get('/summary', async (req: any, res, next) => {
  try {
    const tasksResult = await pool.query(
      `SELECT
        COUNT(*) FILTER (WHERE status = 'pending') AS pending_tasks,
        COUNT(*) FILTER (WHERE status = 'in_progress') AS in_progress_tasks,
        COUNT(*) FILTER (WHERE status = 'completed') AS completed_tasks
       FROM tasks
       WHERE assigned_to = $1`,
      [req.user.userId]
    );

    const batchesResult = await pool.query(
      `SELECT COUNT(*) AS active_batches
       FROM production_batches
       WHERE assigned_worker_id = $1
         AND status IN ('pending', 'in_progress', 'mixing', 'testing', 'packaging')`,
      [req.user.userId]
    );

    const tasksRow = tasksResult.rows[0] || {};
    const batchesRow = batchesResult.rows[0] || {};

    res.json({
      pendingTasks: Number(tasksRow.pending_tasks || 0),
      inProgressTasks: Number(tasksRow.in_progress_tasks || 0),
      completedTasks: Number(tasksRow.completed_tasks || 0),
      activeBatches: Number(batchesRow.active_batches || 0),
    });
  } catch (error) {
    next(error);
  }
});

// NFC tags assigned to worker batches
router.get('/nfc-tags', async (req: any, res, next) => {
  try {
    const result = await pool.query(
      `SELECT n.tag_uid,
              n.batch_id,
              b.batch_number,
              p.name as product_name
       FROM nfc_tags n
       JOIN production_batches b ON n.batch_id = b.id
       JOIN paint_products p ON b.product_id = p.id
       WHERE b.assigned_worker_id = $1
       ORDER BY n.registered_at DESC`,
      [req.user.userId]
    );

    res.json(result.rows);
  } catch (error) {
    next(error);
  }
});

// Products for worker views (active products only)
router.get('/products', async (req, res, next) => {
  try {
    const { page = 1, limit = 100, search } = req.query;
    const offset = (Number(page) - 1) * Number(limit);

    let query = `
      SELECT id, sku, name, color_code, unit_price, unit_size, category
      FROM paint_products
      WHERE is_active = true
    `;
    const params: any[] = [];
    let paramCount = 1;

    if (search) {
      query += ` AND (name ILIKE $${paramCount} OR sku ILIKE $${paramCount})`;
      params.push(`%${search}%`);
      paramCount++;
    }

    query += ` ORDER BY name LIMIT $${paramCount} OFFSET $${paramCount + 1}`;
    params.push(Number(limit), offset);

    const result = await pool.query(query, params);
    res.json(result.rows);
  } catch (error) {
    next(error);
  }
});

// Get assigned tasks
router.get('/tasks', async (req: any, res, next) => {
  try {
    const result = await pool.query(
      `SELECT t.*, b.batch_number, p.name as product_name
       FROM tasks t
       LEFT JOIN production_batches b ON t.batch_id = b.id
       LEFT JOIN paint_products p ON b.product_id = p.id
       WHERE t.assigned_to = $1
       ORDER BY t.created_at DESC`,
      [req.user.userId]
    );

    res.json(result.rows);
  } catch (error) {
    next(error);
  }
});

router.get('/tasks/:id', async (req, res, next) => {
  try {
    const result = await pool.query(
      `SELECT t.*, b.batch_number, p.name as product_name
       FROM tasks t
       LEFT JOIN production_batches b ON t.batch_id = b.id
       LEFT JOIN paint_products p ON b.product_id = p.id
       WHERE t.id = $1 AND t.assigned_to = $2`,
      [req.params.id, (req as any).user.userId]
    );

    if (result.rows.length === 0) {
      return next(createError('Task not found', 404));
    }

    res.json(result.rows[0]);
  } catch (error) {
    next(error);
  }
});

router.put('/tasks/:id/start', async (req: any, res, next) => {
  try {
    const result = await pool.query(
      `UPDATE tasks 
       SET status = 'in_progress', updated_at = NOW()
       WHERE id = $1 AND assigned_to = $2 AND status = 'pending'
       RETURNING *`,
      [req.params.id, req.user.userId]
    );

    if (result.rows.length === 0) {
      return next(createError('Task not found or cannot be started', 404));
    }

    await notificationService.createNotificationsForRoles(
      ['manager'],
      {
        title: 'Task started',
        message: `${req.user.email} started "${result.rows[0].title}".`,
        category: 'task',
        route: '/manager/tasks',
        sourceType: 'task',
        sourceId: result.rows[0].id,
        createdBy: req.user.userId,
      }
    );

    res.json(result.rows[0]);
  } catch (error) {
    next(error);
  }
});

router.put('/tasks/:id/complete', async (req: any, res, next) => {
  try {
    const result = await pool.query(
      `UPDATE tasks 
       SET status = 'completed', completed_at = NOW(), updated_at = NOW()
       WHERE id = $1 AND assigned_to = $2
       RETURNING *`,
      [req.params.id, req.user.userId]
    );

    if (result.rows.length === 0) {
      return next(createError('Task not found', 404));
    }

    // Add to ledger
    await ledgerService.createTransaction(
      'task_completed',
      'tasks',
      req.params.id,
      { taskId: req.params.id, completedBy: req.user.userId },
      req.user.userId
    );

    await notificationService.createNotificationsForRoles(
      ['manager'],
      {
        title: 'Task completed',
        message: `${req.user.email} completed "${result.rows[0].title}".`,
        category: 'task',
        route: '/manager/tasks',
        sourceType: 'task',
        sourceId: result.rows[0].id,
        createdBy: req.user.userId,
      }
    );

    res.json(result.rows[0]);
  } catch (error) {
    next(error);
  }
});

// Create production batch
router.post('/batches', async (req: any, res, next) => {
  try {
    const {
      productId,
      formulaId,
      quantity,
      plannedOutput,
      productionDate,
      expiryDate,
      productionStartAt,
      status,
    } = req.body;

    if (!productId || !formulaId || !quantity) {
      return next(createError('productId, formulaId and quantity required', 400));
    }

    const allowedStatuses = ['pending', 'mixing', 'testing', 'in_progress'];
    if (status && !allowedStatuses.includes(status)) {
      return next(createError('New batches cannot start in packaging, completed, approved, or rejected status', 400));
    }

    const formulaCheck = await pool.query(
      'SELECT id FROM paint_formulas WHERE id = $1 LIMIT 1',
      [formulaId]
    );
    if (formulaCheck.rows.length === 0) {
      return next(createError('Formula not found', 404));
    }

    // Generate batch number
    const batchNumber = `BATCH-${Date.now()}-${Math.random().toString(36).substr(2, 9).toUpperCase()}`;

    const result = await pool.query(
      `INSERT INTO production_batches 
       (batch_number, product_id, formula_id, quantity, planned_output, actual_output, production_start_at, production_date, expiry_date, assigned_worker_id, status)
       VALUES ($1, $2, $3, $4, $5, 0, $6, $7, $8, $9, $10)
       RETURNING *`,
      [
        batchNumber,
        productId,
        formulaId,
        quantity,
        plannedOutput ?? quantity,
        productionStartAt || new Date().toISOString(),
        productionDate || new Date(),
        expiryDate || null,
        req.user.userId,
        status || 'mixing',
      ]
    );

    // Add to ledger
    await ledgerService.createTransaction(
      'batch_created',
      'production_batches',
      result.rows[0].id,
      { batchNumber, productId, formulaId, quantity, plannedOutput: plannedOutput ?? quantity },
      req.user.userId
    );

    res.status(201).json(result.rows[0]);
  } catch (error) {
    next(error);
  }
});

// Get a batch assigned to worker
router.get('/batches/:id', async (req: any, res, next) => {
  try {
    const result = await pool.query(
      `SELECT b.*, p.name as product_name, p.sku as product_sku
       FROM production_batches b
       JOIN paint_products p ON b.product_id = p.id
       WHERE b.id = $1 AND b.assigned_worker_id = $2`,
      [req.params.id, req.user.userId]
    );

    if (result.rows.length === 0) {
      return next(createError('Batch not found', 404));
    }

    res.json(result.rows[0]);
  } catch (error) {
    next(error);
  }
});

// Update a batch assigned to worker (quantity/dates only)
router.put('/batches/:id', async (req: any, res, next) => {
  try {
    const {
      formulaId,
      quantity,
      plannedOutput,
      actualOutput,
      productionDate,
      expiryDate,
      productionStartAt,
      productionEndAt,
      status,
    } = req.body;
    const updates: string[] = [];
    const params: any[] = [];
    let paramCount = 1;

    const batchResult = await pool.query(
      `SELECT id, status, qc_status, planned_output, actual_output
       FROM production_batches
       WHERE id = $1 AND assigned_worker_id = $2
       LIMIT 1`,
      [req.params.id, req.user.userId]
    );
    if (batchResult.rows.length === 0) {
      return next(createError('Batch not found or not assigned to you', 404));
    }
    const currentBatch = batchResult.rows[0];

    if (formulaId !== undefined) {
      const formulaCheck = await pool.query(
        'SELECT id FROM paint_formulas WHERE id = $1 LIMIT 1',
        [formulaId]
      );
      if (formulaCheck.rows.length === 0) {
        return next(createError('Formula not found', 404));
      }
      updates.push(`formula_id = $${paramCount}`);
      params.push(formulaId);
      paramCount++;
    }

    if (quantity !== undefined) {
      updates.push(`quantity = $${paramCount}`);
      params.push(quantity);
      paramCount++;
    }
    if (plannedOutput !== undefined) {
      updates.push(`planned_output = $${paramCount}`);
      params.push(plannedOutput);
      paramCount++;
    }
    if (actualOutput !== undefined) {
      updates.push(`actual_output = $${paramCount}`);
      params.push(actualOutput);
      paramCount++;
    }
    if (productionDate !== undefined) {
      updates.push(`production_date = $${paramCount}`);
      params.push(productionDate);
      paramCount++;
    }
    if (expiryDate !== undefined) {
      updates.push(`expiry_date = $${paramCount}`);
      params.push(expiryDate);
      paramCount++;
    }
    if (productionStartAt !== undefined) {
      updates.push(`production_start_at = $${paramCount}`);
      params.push(productionStartAt || null);
      paramCount++;
    }
    if (productionEndAt !== undefined) {
      updates.push(`production_end_at = $${paramCount}`);
      params.push(productionEndAt || null);
      paramCount++;
    }
    if (status !== undefined) {
      const allowedStatuses = ['mixing', 'testing', 'packaging', 'completed', 'in_progress', 'pending'];
      if (!allowedStatuses.includes(status)) {
        return next(createError('Invalid status value', 400));
      }
      if (status === 'packaging' && currentBatch.qc_status !== 'approved') {
        return next(createError('Packaging cannot start before QC approval', 400));
      }
      if (status === 'completed' && currentBatch.status !== 'packaging') {
        return next(createError('Batch must be in packaging status before completion', 400));
      }
      updates.push(`status = $${paramCount}`);
      params.push(status);
      paramCount++;
    }

    if (updates.length === 0) {
      return next(createError('No fields to update', 400));
    }

    const nextPlanned = plannedOutput ?? Number(currentBatch.planned_output || 0);
    const nextActual = actualOutput ?? Number(currentBatch.actual_output || 0);
    const waste = Math.max(nextPlanned - nextActual, 0);
    updates.push(`waste_quantity = $${paramCount}`);
    params.push(waste);
    paramCount++;

    updates.push(`updated_at = NOW()`);
    params.push(req.params.id, req.user.userId);

    const result = await pool.query(
      `UPDATE production_batches
       SET ${updates.join(', ')}
       WHERE id = $${paramCount} AND assigned_worker_id = $${paramCount + 1}
       RETURNING *`,
      params
    );

    if (result.rows.length === 0) {
      return next(createError('Batch not found or not assigned to you', 404));
    }

    res.json(result.rows[0]);
  } catch (error) {
    next(error);
  }
});

// Delete a batch assigned to worker (pending/in_progress only)
router.delete('/batches/:id', async (req: any, res, next) => {
  try {
    const result = await pool.query(
      `DELETE FROM production_batches
       WHERE id = $1 AND assigned_worker_id = $2 AND status IN ('pending', 'in_progress')
       RETURNING id`,
      [req.params.id, req.user.userId]
    );

    if (result.rows.length === 0) {
      return next(createError('Batch not found or cannot be deleted', 404));
    }

    res.json({ id: result.rows[0].id });
  } catch (error) {
    next(error);
  }
});

// Record material usage
router.post('/batches/:id/materials', async (req: any, res, next) => {
  try {
    const { materialId, quantityUsed, unit } = req.body;

    if (!materialId || !quantityUsed || !unit) {
      return next(createError('materialId, quantityUsed, and unit required', 400));
    }

    // Verify batch exists and is assigned to worker
    const batchCheck = await pool.query(
      'SELECT id FROM production_batches WHERE id = $1 AND assigned_worker_id = $2',
      [req.params.id, req.user.userId]
    );

    if (batchCheck.rows.length === 0) {
      return next(createError('Batch not found or not assigned to you', 404));
    }

    const result = await pool.query(
      `INSERT INTO batch_materials (batch_id, material_id, quantity_used, unit)
       VALUES ($1, $2, $3, $4)
       RETURNING *`,
      [req.params.id, materialId, quantityUsed, unit]
    );

    // Update material stock
    await pool.query(
      'UPDATE materials SET current_stock = current_stock - $1, updated_at = NOW() WHERE id = $2',
      [quantityUsed, materialId]
    );

    res.status(201).json(result.rows[0]);
  } catch (error) {
    next(error);
  }
});

// Report defect
router.post('/defects', async (req: any, res, next) => {
  try {
    const { batchId, description, severity } = req.body;

    if (!batchId || !description) {
      return next(createError('batchId and description required', 400));
    }

    // Create anomaly record
    const result = await pool.query(
      `INSERT INTO ml_anomalies (batch_id, anomaly_type, severity, details)
       VALUES ($1, 'quality_issue', $2, $3)
       RETURNING *`,
      [
        batchId,
        severity || 'medium',
        JSON.stringify({ description, reportedBy: req.user.userId }),
      ]
    );

    await notificationService.createNotificationsForRoles(
      ['manager', 'qc_technician'],
      {
        title: 'New defect reported',
        message: `${req.user.email} reported a ${severity || 'medium'} severity defect.`,
        category: 'quality',
        route: '/manager/quality',
        sourceType: 'quality_issue',
        sourceId: result.rows[0].id,
        createdBy: req.user.userId,
      }
    );

    res.status(201).json(result.rows[0]);
  } catch (error) {
    next(error);
  }
});

// Get work history
router.get('/history', async (req: any, res, next) => {
  try {
    const { page = 1, limit = 20 } = req.query;
    const offset = (Number(page) - 1) * Number(limit);

    const result = await pool.query(
      `SELECT b.*, p.name as product_name, t.title as task_title,
              f.formula_code,
              f.name as formula_name,
              (
                SELECT COALESCE(
                  json_agg(
                    json_build_object(
                      'materialId', bm.material_id,
                      'materialName', m.name,
                      'materialSku', m.sku,
                      'quantityUsed', bm.quantity_used,
                      'unit', bm.unit,
                      'createdAt', bm.created_at
                    )
                    ORDER BY bm.created_at DESC
                  ),
                  '[]'::json
                )
                FROM batch_materials bm
                JOIN materials m ON m.id = bm.material_id
                WHERE bm.batch_id = b.id
              ) as materials_used
       FROM production_batches b
       JOIN paint_products p ON b.product_id = p.id
       LEFT JOIN paint_formulas f ON f.id = b.formula_id
       LEFT JOIN tasks t ON t.batch_id = b.id
       WHERE b.assigned_worker_id = $1
       ORDER BY b.created_at DESC
       LIMIT $2 OFFSET $3`,
      [req.user.userId, Number(limit), offset]
    );

    res.json(result.rows);
  } catch (error) {
    next(error);
  }
});

export default router;
