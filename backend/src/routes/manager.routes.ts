import { Router } from 'express';
import { authenticate, requireRole } from '../middleware/auth.middleware';
import { pool } from '../config/database';
import { createError } from '../middleware/error.middleware';
import ledgerService from '../services/ledger.service';
import notificationService from '../services/notification.service';

const router = Router();

router.use(authenticate);
router.use(requireRole('manager'));

// Manager dashboard summary
router.get('/summary', async (req, res, next) => {
  try {
    const [tasksResult, batchesResult, approvalsResult, qualityResult] = await Promise.all([
      pool.query(
        `SELECT
          COUNT(*) FILTER (WHERE status = 'pending') AS pending_tasks
         FROM tasks`
      ),
      pool.query(
        `SELECT COUNT(*) AS in_progress_batches
         FROM production_batches
         WHERE status IN ('pending', 'in_progress', 'mixing', 'testing', 'packaging')`
      ),
      pool.query(
        `SELECT COUNT(*) AS pending_approvals
         FROM production_batches
         WHERE status = 'completed'`
      ),
      pool.query(
        `SELECT COUNT(*) AS quality_issues
         FROM ml_anomalies
         WHERE severity IN ('high', 'critical')`
      ),
    ]);

    res.json({
      pendingTasks: Number(tasksResult.rows[0]?.pending_tasks || 0),
      inProgressBatches: Number(batchesResult.rows[0]?.in_progress_batches || 0),
      pendingApprovals: Number(approvalsResult.rows[0]?.pending_approvals || 0),
      qualityIssues: Number(qualityResult.rows[0]?.quality_issues || 0),
    });
  } catch (error) {
    next(error);
  }
});

// Get workers
router.get('/workers', async (req, res, next) => {
  try {
    const result = await pool.query(
      `SELECT id, email, first_name, last_name, phone, is_active
       FROM users WHERE role = 'worker' ORDER BY first_name, last_name`
    );

    res.json(result.rows);
  } catch (error) {
    next(error);
  }
});

// Get tasks (manager view)
router.get('/tasks', async (req, res, next) => {
  try {
    const result = await pool.query(
      `SELECT t.*,
              b.batch_number,
              u.first_name || ' ' || u.last_name as worker_name
       FROM tasks t
       LEFT JOIN production_batches b ON t.batch_id = b.id
       LEFT JOIN users u ON t.assigned_to = u.id
       ORDER BY t.created_at DESC`
    );

    res.json(result.rows);
  } catch (error) {
    next(error);
  }
});

// Create task
router.post('/tasks', async (req: any, res, next) => {
  try {
    const { title, description, assignedTo, batchId, priority, dueDate } = req.body;

    if (!title || !assignedTo) {
      return next(createError('title and assignedTo required', 400));
    }

    const result = await pool.query(
      `INSERT INTO tasks 
       (title, description, assigned_to, assigned_by, batch_id, priority, due_date, status)
       VALUES ($1, $2, $3, $4, $5, $6, $7, 'pending')
       RETURNING *`,
      [
        title,
        description || null,
        assignedTo,
        req.user.userId,
        batchId || null,
        priority || 'medium',
        dueDate || null,
      ]
    );

    // Add to ledger
    await ledgerService.createTransaction(
      'task_created',
      'tasks',
      result.rows[0].id,
      { title, assignedTo, batchId },
      req.user.userId
    );

    await notificationService.createNotification({
      userId: assignedTo,
      title: 'New task assigned',
      message: `You have been assigned "${title}".`,
      category: 'task',
      route: '/worker/tasks',
      sourceType: 'task',
      sourceId: result.rows[0].id,
      metadata: {
        priority: result.rows[0].priority,
        dueDate: result.rows[0].due_date,
      },
      createdBy: req.user.userId,
    });

    res.status(201).json(result.rows[0]);
  } catch (error) {
    next(error);
  }
});

// Delete task
router.delete('/tasks/:id', async (req: any, res, next) => {
  try {
    const result = await pool.query(
      `DELETE FROM tasks WHERE id = $1 RETURNING id`,
      [req.params.id]
    );

    if (result.rows.length === 0) {
      return next(createError('Task not found', 404));
    }

    res.json({ id: result.rows[0].id });
  } catch (error) {
    next(error);
  }
});

// Update task
router.put('/tasks/:id', async (req: any, res, next) => {
  try {
    const { title, description, assignedTo, priority, dueDate, status } = req.body;
    const updates: string[] = [];
    const params: any[] = [];
    let paramCount = 1;

    const existingTaskResult = await pool.query(
      `SELECT id, title, assigned_to, priority, due_date, status
       FROM tasks
       WHERE id = $1
       LIMIT 1`,
      [req.params.id]
    );

    if (existingTaskResult.rows.length === 0) {
      return next(createError('Task not found', 404));
    }

    const existingTask = existingTaskResult.rows[0];

    if (title) {
      updates.push(`title = $${paramCount}`);
      params.push(title);
      paramCount++;
    }
    if (description !== undefined) {
      updates.push(`description = $${paramCount}`);
      params.push(description);
      paramCount++;
    }
    if (assignedTo) {
      updates.push(`assigned_to = $${paramCount}`);
      params.push(assignedTo);
      paramCount++;
    }
    if (priority) {
      updates.push(`priority = $${paramCount}`);
      params.push(priority);
      paramCount++;
    }
    if (dueDate !== undefined) {
      updates.push(`due_date = $${paramCount}`);
      params.push(dueDate);
      paramCount++;
    }
    if (status) {
      updates.push(`status = $${paramCount}`);
      params.push(status);
      paramCount++;
    }

    if (updates.length === 0) {
      return next(createError('No fields to update', 400));
    }

    updates.push(`updated_at = NOW()`);
    params.push(req.params.id);

    const result = await pool.query(
      `UPDATE tasks SET ${updates.join(', ')} WHERE id = $${paramCount} RETURNING *`,
      params
    );

    if (result.rows.length === 0) {
      return next(createError('Task not found', 404));
    }

    const updatedTask = result.rows[0];
    const recipientUserId = updatedTask.assigned_to || existingTask.assigned_to;

    if (recipientUserId) {
      const wasReassigned = Boolean(assignedTo) && assignedTo !== existingTask.assigned_to;
      await notificationService.createNotification({
        userId: recipientUserId,
        title: wasReassigned ? 'Task reassigned to you' : 'Task updated',
        message: wasReassigned
          ? `You are now responsible for "${updatedTask.title}".`
          : `"${updatedTask.title}" was updated by a manager.`,
        category: 'task',
        route: '/worker/tasks',
        sourceType: 'task',
        sourceId: updatedTask.id,
        metadata: {
          status: updatedTask.status,
          priority: updatedTask.priority,
          dueDate: updatedTask.due_date,
        },
        createdBy: req.user.userId,
      });
    }

    res.json(updatedTask);
  } catch (error) {
    next(error);
  }
});

// Get production status
router.get('/production/status', async (req, res, next) => {
  try {
    const result = await pool.query(
      `SELECT
        b.*,
        p.name as product_name,
        u.first_name || ' ' || u.last_name as worker_name,
        (
          SELECT COUNT(*)
          FROM tasks t
          WHERE t.batch_id = b.id AND t.status = 'pending'
        ) as pending_tasks,
        (
          SELECT COUNT(*)
          FROM tasks t
          WHERE t.batch_id = b.id AND t.status = 'in_progress'
        ) as in_progress_tasks,
        latest_test.viscosity as latest_viscosity,
        latest_test.density as latest_density,
        latest_test.color_accuracy as latest_color_accuracy,
        latest_test.status as latest_qc_result,
        latest_test.tested_at as latest_qc_tested_at,
        tester.first_name || ' ' || tester.last_name as latest_qc_tested_by
       FROM production_batches b
       JOIN paint_products p ON b.product_id = p.id
       LEFT JOIN users u ON b.assigned_worker_id = u.id
       LEFT JOIN LATERAL (
         SELECT q.*
         FROM qc_tests q
         WHERE q.batch_id = b.id
         ORDER BY q.tested_at DESC
         LIMIT 1
       ) latest_test ON true
       LEFT JOIN users tester ON tester.id = latest_test.tested_by
       WHERE b.status IN ('in_progress', 'pending', 'mixing', 'testing', 'packaging')
       ORDER BY b.created_at DESC`
    );

    res.json(result.rows);
  } catch (error) {
    next(error);
  }
});

// Get batches pending approval
router.get('/batches/pending-approval', async (req, res, next) => {
  try {
    const result = await pool.query(
      `SELECT b.*, p.name as product_name, p.sku as product_sku,
             u.first_name || ' ' || u.last_name as worker_name,
             CASE
               WHEN latest_test.id IS NULL THEN NULL
               ELSE json_build_object(
                 'id', latest_test.id,
                 'viscosity', latest_test.viscosity,
                 'density', latest_test.density,
                 'colorAccuracy', latest_test.color_accuracy,
                 'status', latest_test.status,
                 'remarks', latest_test.remarks,
                 'testedAt', latest_test.tested_at,
                 'testedBy', tester.first_name || ' ' || tester.last_name
               )
             END as quality_control_data
       FROM production_batches b
       JOIN paint_products p ON b.product_id = p.id
       LEFT JOIN users u ON b.assigned_worker_id = u.id
       LEFT JOIN LATERAL (
         SELECT q.*
         FROM qc_tests q
         WHERE q.batch_id = b.id
         ORDER BY q.tested_at DESC
         LIMIT 1
       ) latest_test ON true
       LEFT JOIN users tester ON tester.id = latest_test.tested_by
       WHERE b.status = 'completed'
       ORDER BY b.created_at DESC`
    );

    res.json(result.rows);
  } catch (error) {
    next(error);
  }
});

// Approve batch
router.put('/batches/:id/approve', async (req: any, res, next) => {
  try {
    const result = await pool.query(
      `UPDATE production_batches 
       SET status = 'approved', approved_by = $1, approved_at = NOW(), updated_at = NOW()
       WHERE id = $2 AND status = 'completed' AND qc_status = 'approved'
       RETURNING *`,
      [req.user.userId, req.params.id]
    );

    if (result.rows.length === 0) {
      return next(createError('Batch not found, not completed, or missing QC approval', 404));
    }

    // Add to ledger
    await ledgerService.createTransaction(
      'batch_approved',
      'production_batches',
      req.params.id,
      { batchId: req.params.id, approvedBy: req.user.userId },
      req.user.userId
    );

    if (result.rows[0]?.assigned_worker_id) {
      await notificationService.createNotification({
        userId: result.rows[0].assigned_worker_id,
        title: 'Batch approved',
        message: `Batch ${result.rows[0].batch_number} has been approved.`,
        category: 'batch',
        route: '/worker/history',
        sourceType: 'batch',
        sourceId: result.rows[0].id,
        createdBy: req.user.userId,
      });
    }

    res.json(result.rows[0]);
  } catch (error) {
    next(error);
  }
});

// Reject batch
router.put('/batches/:id/reject', async (req: any, res, next) => {
  try {
    const result = await pool.query(
      `UPDATE production_batches 
       SET status = 'rejected', approved_by = $1, approved_at = NOW(), updated_at = NOW()
       WHERE id = $2 AND status = 'completed'
       RETURNING *`,
      [req.user.userId, req.params.id]
    );

    if (result.rows.length === 0) {
      return next(createError('Batch not found or not ready for rejection', 404));
    }

    await ledgerService.createTransaction(
      'batch_rejected',
      'production_batches',
      req.params.id,
      { batchId: req.params.id, rejectedBy: req.user.userId },
      req.user.userId
    );

    if (result.rows[0]?.assigned_worker_id) {
      await notificationService.createNotification({
        userId: result.rows[0].assigned_worker_id,
        title: 'Batch rejected',
        message: `Batch ${result.rows[0].batch_number} was rejected and needs attention.`,
        category: 'batch',
        route: '/worker/history',
        sourceType: 'batch',
        sourceId: result.rows[0].id,
        createdBy: req.user.userId,
      });
    }

    res.json(result.rows[0]);
  } catch (error) {
    next(error);
  }
});

// Get inventory movements
router.get('/inventory/movements', async (req, res, next) => {
  try {
    const { page = 1, limit = 50 } = req.query;
    const offset = (Number(page) - 1) * Number(limit);

    const result = await pool.query(
      `SELECT im.*, b.batch_number, p.name as product_name,
             u.first_name || ' ' || u.last_name as scanned_by_name
       FROM inventory_movements im
       JOIN production_batches b ON im.batch_id = b.id
       JOIN paint_products p ON b.product_id = p.id
       LEFT JOIN users u ON im.scanned_by = u.id
       ORDER BY im.scan_timestamp DESC
       LIMIT $1 OFFSET $2`,
      [Number(limit), offset]
    );

    res.json(result.rows);
  } catch (error) {
    next(error);
  }
});

// Quality issues
router.get('/quality/issues', async (req, res, next) => {
  try {
    const result = await pool.query(
      `SELECT a.*,
              b.batch_number,
              p.name as product_name
       FROM ml_anomalies a
       LEFT JOIN production_batches b ON a.batch_id = b.id
       LEFT JOIN paint_products p ON b.product_id = p.id
       ORDER BY a.created_at DESC`
    );

    res.json(result.rows);
  } catch (error) {
    next(error);
  }
});

// Generate production report
router.get('/reports/production', async (req, res, next) => {
  try {
    const { startDate, endDate } = req.query;

    let query = `
      SELECT 
        DATE(b.production_date) as date,
        COUNT(*) as batch_count,
        SUM(b.quantity) as total_quantity,
        COUNT(*) FILTER (WHERE b.status = 'approved') as approved_count
      FROM production_batches b
      WHERE 1=1
    `;
    const params: any[] = [];
    let paramCount = 1;

    if (startDate) {
      query += ` AND b.production_date >= $${paramCount}`;
      params.push(startDate);
      paramCount++;
    }

    if (endDate) {
      query += ` AND b.production_date <= $${paramCount}`;
      params.push(endDate);
      paramCount++;
    }

    query += ` GROUP BY DATE(b.production_date) ORDER BY date DESC`;

    const result = await pool.query(query, params);
    res.json(result.rows);
  } catch (error) {
    next(error);
  }
});

// Inventory report summary
router.get('/reports/inventory', async (req, res, next) => {
  try {
    const { startDate, endDate } = req.query;
    let query = `
      SELECT DATE(im.scan_timestamp) as date,
             COUNT(*) as movement_count,
             SUM(im.quantity) as total_quantity
      FROM inventory_movements im
      WHERE 1=1
    `;
    const params: any[] = [];
    let paramCount = 1;

    if (startDate) {
      query += ` AND im.scan_timestamp >= $${paramCount}`;
      params.push(startDate);
      paramCount++;
    }
    if (endDate) {
      query += ` AND im.scan_timestamp <= $${paramCount}`;
      params.push(endDate);
      paramCount++;
    }

    query += ` GROUP BY DATE(im.scan_timestamp) ORDER BY date DESC`;
    const result = await pool.query(query, params);
    res.json(result.rows);
  } catch (error) {
    next(error);
  }
});

// Quality report summary
router.get('/reports/quality', async (req, res, next) => {
  try {
    const { startDate, endDate } = req.query;
    let query = `
      SELECT DATE(a.created_at) as date,
             COUNT(*) as issue_count,
             COUNT(*) FILTER (WHERE severity IN ('high','critical')) as critical_count
      FROM ml_anomalies a
      WHERE 1=1
    `;
    const params: any[] = [];
    let paramCount = 1;

    if (startDate) {
      query += ` AND a.created_at >= $${paramCount}`;
      params.push(startDate);
      paramCount++;
    }
    if (endDate) {
      query += ` AND a.created_at <= $${paramCount}`;
      params.push(endDate);
      paramCount++;
    }

    query += ` GROUP BY DATE(a.created_at) ORDER BY date DESC`;
    const result = await pool.query(query, params);
    res.json(result.rows);
  } catch (error) {
    next(error);
  }
});

// Export report as CSV
router.post('/reports/generate', async (req, res, next) => {
  try {
    const { reportType, startDate, endDate } = req.body || {};

    let endpoint = 'production';
    if (reportType === 'inventory' || reportType === 'quality') {
      endpoint = reportType;
    }

    const url = `/manager/reports/${endpoint}`;
    const response = await (async () => {
      if (endpoint === 'production') {
        return pool.query(
          `SELECT DATE(b.production_date) as date,
                  COUNT(*) as batch_count,
                  SUM(b.quantity) as total_quantity,
                  COUNT(*) FILTER (WHERE b.status = 'approved') as approved_count
           FROM production_batches b
           WHERE ($1::date IS NULL OR b.production_date >= $1)
             AND ($2::date IS NULL OR b.production_date <= $2)
           GROUP BY DATE(b.production_date) ORDER BY date DESC`,
          [startDate || null, endDate || null]
        );
      }
      if (endpoint === 'inventory') {
        return pool.query(
          `SELECT DATE(im.scan_timestamp) as date,
                  COUNT(*) as movement_count,
                  SUM(im.quantity) as total_quantity
           FROM inventory_movements im
           WHERE ($1::timestamptz IS NULL OR im.scan_timestamp >= $1)
             AND ($2::timestamptz IS NULL OR im.scan_timestamp <= $2)
           GROUP BY DATE(im.scan_timestamp) ORDER BY date DESC`,
          [startDate || null, endDate || null]
        );
      }
      return pool.query(
        `SELECT DATE(a.created_at) as date,
                COUNT(*) as issue_count,
                COUNT(*) FILTER (WHERE severity IN ('high','critical')) as critical_count
         FROM ml_anomalies a
         WHERE ($1::timestamptz IS NULL OR a.created_at >= $1)
           AND ($2::timestamptz IS NULL OR a.created_at <= $2)
         GROUP BY DATE(a.created_at) ORDER BY date DESC`,
        [startDate || null, endDate || null]
      );
    })();

    const rows = response.rows || [];
    const headers = rows.length > 0 ? Object.keys(rows[0]) : [];
    const csv = [
      headers.join(','),
      ...rows.map((row: any) =>
        headers.map((h) => JSON.stringify(row[h] ?? '')).join(',')
      ),
    ].join('\n');

    res.setHeader('Content-Type', 'text/csv');
    res.setHeader('Content-Disposition', `attachment; filename=report-${endpoint}.csv`);
    res.send(csv);
  } catch (error) {
    next(error);
  }
});

export default router;
