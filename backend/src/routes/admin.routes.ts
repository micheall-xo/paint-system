import { Router } from 'express';
import { authenticate, requireRole } from '../middleware/auth.middleware';
import { auditLog } from '../middleware/audit.middleware';
import { pool } from '../config/database';
import { createError } from '../middleware/error.middleware';
import { z } from 'zod';

const router = Router();
const analyticsCache = {
  data: null as null | {
    production: any;
    sales: any;
    payments: any;
  },
  timestamp: 0,
};
const ANALYTICS_TTL_MS = 30 * 1000;
let paintProductsHasDescription: boolean | null = null;
let paintProductsHasFormulation: boolean | null = null;
let paintProductsFormulationIsJson: boolean | null = null;
let materialsHasSku: boolean | null = null;

const hasPaintProductDescriptionColumn = async () => {
  if (paintProductsHasDescription !== null) {
    return paintProductsHasDescription;
  }
  const result = await pool.query(
    `SELECT 1
     FROM information_schema.columns
     WHERE table_name = 'paint_products' AND column_name = 'description'
     LIMIT 1`
  );
  paintProductsHasDescription = result.rows.length > 0;
  return paintProductsHasDescription;
};

const hasPaintProductFormulationColumn = async () => {
  if (paintProductsHasFormulation !== null) {
    return paintProductsHasFormulation;
  }
  const result = await pool.query(
    `SELECT 1
     FROM information_schema.columns
     WHERE table_name = 'paint_products' AND column_name = 'formulation'
     LIMIT 1`
  );
  paintProductsHasFormulation = result.rows.length > 0;
  return paintProductsHasFormulation;
};

const isPaintProductFormulationJson = async () => {
  if (paintProductsFormulationIsJson !== null) {
    return paintProductsFormulationIsJson;
  }
  const result = await pool.query(
    `SELECT data_type
     FROM information_schema.columns
     WHERE table_name = 'paint_products' AND column_name = 'formulation'
     LIMIT 1`
  );
  paintProductsFormulationIsJson = result.rows[0]?.data_type === 'json' || result.rows[0]?.data_type === 'jsonb';
  return paintProductsFormulationIsJson;
};

const hasMaterialsSkuColumn = async () => {
  if (materialsHasSku !== null) {
    return materialsHasSku;
  }
  const result = await pool.query(
    `SELECT 1
     FROM information_schema.columns
     WHERE table_name = 'materials' AND column_name = 'sku'
     LIMIT 1`
  );
  materialsHasSku = result.rows.length > 0;
  return materialsHasSku;
};

const generateMaterialSku = (name: string) => {
  const base = name
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '')
    .slice(0, 18);
  const suffix = Math.random().toString(36).slice(2, 6).toUpperCase();
  return base ? `${base}-${suffix}` : `MAT-${suffix}`;
};

const normalizeFormulationValue = async (value?: string) => {
  const isJson = await isPaintProductFormulationJson();
  if (!isJson) {
    return value?.trim() || 'standard';
  }
  if (!value || !value.trim()) {
    return { label: 'standard' };
  }
  try {
    return JSON.parse(value);
  } catch {
    return { label: value.trim() };
  }
};

router.use(authenticate);
router.use(requireRole('admin'));
router.use(auditLog);

// User Management
router.get('/users', async (req, res, next) => {
  try {
    const { page = 1, limit = 20, role, search } = req.query;
    const offset = (Number(page) - 1) * Number(limit);

    let query = 'SELECT id, email, role, first_name, last_name, phone, is_active, created_at FROM users WHERE 1=1';
    const params: any[] = [];
    let paramCount = 1;

    if (role) {
      query += ` AND role = $${paramCount}`;
      params.push(role);
      paramCount++;
    }

    if (search) {
      query += ` AND (email ILIKE $${paramCount} OR first_name ILIKE $${paramCount} OR last_name ILIKE $${paramCount})`;
      params.push(`%${search}%`);
      paramCount++;
    }

    query += ` ORDER BY created_at DESC LIMIT $${paramCount} OFFSET $${paramCount + 1}`;
    params.push(Number(limit), offset);

    const result = await pool.query(query, params);
    const countResult = await pool.query('SELECT COUNT(*) as total FROM users');

    res.json({
      users: result.rows,
      total: parseInt(countResult.rows[0].total),
      page: Number(page),
      limit: Number(limit),
    });
  } catch (error) {
    next(error);
  }
});

router.get('/users/:id', async (req, res, next) => {
  try {
    const result = await pool.query(
      'SELECT id, email, role, first_name, last_name, phone, is_active, created_at FROM users WHERE id = $1',
      [req.params.id]
    );

    if (result.rows.length === 0) {
      return next(createError('User not found', 404));
    }

    res.json(result.rows[0]);
  } catch (error) {
    next(error);
  }
});

router.post('/users', async (req, res, next) => {
  try {
    const { email, password, firstName, lastName, phone, role } = req.body;

    if (!email || !password || !firstName || !lastName || !role) {
      return next(createError('Missing required fields', 400));
    }

    const authService = require('../services/auth.service').default;
    const result = await authService.register({
      email,
      password,
      firstName,
      lastName,
      phone,
      role,
    });

    res.status(201).json({ userId: result.userId });
  } catch (error) {
    next(error);
  }
});

router.put('/users/:id', async (req, res, next) => {
  try {
    const { firstName, lastName, phone, role } = req.body;
    const updates: string[] = [];
    const params: any[] = [];
    let paramCount = 1;

    if (firstName) {
      updates.push(`first_name = $${paramCount}`);
      params.push(firstName);
      paramCount++;
    }
    if (lastName) {
      updates.push(`last_name = $${paramCount}`);
      params.push(lastName);
      paramCount++;
    }
    if (phone !== undefined) {
      updates.push(`phone = $${paramCount}`);
      params.push(phone);
      paramCount++;
    }
    if (role) {
      updates.push(`role = $${paramCount}`);
      params.push(role);
      paramCount++;
    }

    if (updates.length === 0) {
      return next(createError('No fields to update', 400));
    }

    updates.push(`updated_at = NOW()`);
    params.push(req.params.id);

    const result = await pool.query(
      `UPDATE users SET ${updates.join(', ')} WHERE id = $${paramCount} RETURNING *`,
      params
    );

    res.json(result.rows[0]);
  } catch (error) {
    next(error);
  }
});

router.put('/users/:id/suspend', async (req, res, next) => {
  try {
    const { isActive } = req.body;
    const result = await pool.query(
      'UPDATE users SET is_active = $1, updated_at = NOW() WHERE id = $2 RETURNING *',
      [isActive !== false, req.params.id]
    );

    if (result.rows.length === 0) {
      return next(createError('User not found', 404));
    }

    res.json(result.rows[0]);
  } catch (error) {
    next(error);
  }
});

// Transactions
router.get('/transactions', async (req, res, next) => {
  try {
    const { page = 1, limit = 50, status, startDate, endDate, includeTotal } = req.query;
    const offset = (Number(page) - 1) * Number(limit);
    const shouldIncludeTotal = includeTotal !== 'false';

    let query = `
      SELECT pt.*, u.email as customer_email, o.order_number
      FROM payment_transactions pt
      LEFT JOIN users u ON pt.user_id = u.id
      LEFT JOIN orders o ON pt.order_id = o.id
      WHERE 1=1
    `;
    const params: any[] = [];
    let paramCount = 1;

    if (status) {
      query += ` AND pt.status = $${paramCount}`;
      params.push(status);
      paramCount++;
    }

    if (startDate) {
      query += ` AND pt.created_at >= $${paramCount}`;
      params.push(startDate);
      paramCount++;
    }

    if (endDate) {
      query += ` AND pt.created_at <= $${paramCount}`;
      params.push(endDate);
      paramCount++;
    }

    query += ` ORDER BY pt.created_at DESC LIMIT $${paramCount} OFFSET $${paramCount + 1}`;
    params.push(Number(limit), offset);

    const resultPromise = pool.query(query, params);
    const countPromise = shouldIncludeTotal
      ? pool.query('SELECT COUNT(*) as total FROM payment_transactions')
      : Promise.resolve({ rows: [{ total: null }] } as any);

    const [result, countResult] = await Promise.all([resultPromise, countPromise]);

    res.json({
      transactions: result.rows,
      total: countResult.rows[0].total ? parseInt(countResult.rows[0].total) : null,
      page: Number(page),
      limit: Number(limit),
    });
  } catch (error) {
    next(error);
  }
});

router.get('/transactions/:id', async (req, res, next) => {
  try {
    const result = await pool.query(
      `SELECT pt.*, u.email as customer_email, o.order_number
       FROM payment_transactions pt
       LEFT JOIN users u ON pt.user_id = u.id
       LEFT JOIN orders o ON pt.order_id = o.id
       WHERE pt.id = $1`,
      [req.params.id]
    );

    if (result.rows.length === 0) {
      return next(createError('Transaction not found', 404));
    }

    res.json(result.rows[0]);
  } catch (error) {
    next(error);
  }
});

// Batches
router.get('/batches', async (req, res, next) => {
  try {
    const { page = 1, limit = 20, status } = req.query;
    const offset = (Number(page) - 1) * Number(limit);

    let query = `
      SELECT b.*, p.name as product_name, p.sku as product_sku,
             u1.first_name || ' ' || u1.last_name as worker_name,
             u2.first_name || ' ' || u2.last_name as approver_name
      FROM production_batches b
      JOIN paint_products p ON b.product_id = p.id
      LEFT JOIN users u1 ON b.assigned_worker_id = u1.id
      LEFT JOIN users u2 ON b.approved_by = u2.id
      WHERE 1=1
    `;
    const params: any[] = [];
    let paramCount = 1;

    if (status) {
      query += ` AND b.status = $${paramCount}`;
      params.push(status);
      paramCount++;
    }

    query += ` ORDER BY b.created_at DESC LIMIT $${paramCount} OFFSET $${paramCount + 1}`;
    params.push(Number(limit), offset);

    const result = await pool.query(query, params);
    const countResult = await pool.query(
      `SELECT COUNT(*) as total FROM production_batches ${status ? 'WHERE status = $1' : ''}`,
      status ? [status] : []
    );

    res.json({
      batches: result.rows,
      total: parseInt(countResult.rows[0].total),
      page: Number(page),
      limit: Number(limit),
    });
  } catch (error) {
    next(error);
  }
});

router.post('/batches', async (req, res, next) => {
  try {
    const schema = z.object({
      batchNumber: z.string().min(1),
      productId: z.string().uuid(),
      quantity: z.number().positive(),
      productionDate: z.string().optional(),
      expiryDate: z.string().optional(),
      assignedWorkerId: z.string().uuid().optional(),
      status: z.enum(['pending', 'in_progress', 'completed', 'approved', 'rejected']).optional(),
    });
    const data = schema.parse(req.body);

    const result = await pool.query(
      `INSERT INTO production_batches 
       (batch_number, product_id, quantity, production_date, expiry_date, assigned_worker_id, status)
       VALUES ($1, $2, $3, $4, $5, $6, $7)
       RETURNING *`,
      [
        data.batchNumber,
        data.productId,
        data.quantity,
        data.productionDate || new Date(),
        data.expiryDate || null,
        data.assignedWorkerId || null,
        data.status || 'pending',
      ]
    );

    res.status(201).json(result.rows[0]);
  } catch (error) {
    if (error instanceof z.ZodError) {
      return next(createError('Validation error: ' + error.errors[0].message, 400));
    }
    next(error);
  }
});

router.put('/batches/:id/approve', async (req: any, res, next) => {
  try {
    const result = await pool.query(
      `UPDATE production_batches 
       SET status = 'approved', approved_by = $1, approved_at = NOW(), updated_at = NOW()
       WHERE id = $2 RETURNING *`,
      [req.user.userId, req.params.id]
    );

    if (result.rows.length === 0) {
      return next(createError('Batch not found', 404));
    }

    res.json(result.rows[0]);
  } catch (error) {
    next(error);
  }
});

router.put('/batches/:id/reject', async (req: any, res, next) => {
  try {
    const result = await pool.query(
      `UPDATE production_batches 
       SET status = 'rejected', approved_by = $1, approved_at = NOW(), updated_at = NOW()
       WHERE id = $2 RETURNING *`,
      [req.user.userId, req.params.id]
    );

    if (result.rows.length === 0) {
      return next(createError('Batch not found', 404));
    }

    res.json(result.rows[0]);
  } catch (error) {
    next(error);
  }
});

router.put('/batches/:id', async (req, res, next) => {
  try {
    const schema = z.object({
      batchNumber: z.string().min(1).optional(),
      productId: z.string().uuid().optional(),
      quantity: z.coerce.number().nonnegative().optional(),
      productionDate: z.string().optional(),
      expiryDate: z.string().optional(),
      assignedWorkerId: z.string().uuid().optional().nullable(),
      status: z.enum(['pending', 'in_progress', 'completed', 'approved', 'rejected']).optional(),
    });
    const data = schema.parse(req.body);

    const updates: string[] = [];
    const params: any[] = [];
    let paramCount = 1;

    if (data.batchNumber) {
      updates.push(`batch_number = $${paramCount}`);
      params.push(data.batchNumber);
      paramCount++;
    }
    if (data.productId) {
      updates.push(`product_id = $${paramCount}`);
      params.push(data.productId);
      paramCount++;
    }
    if (data.quantity !== undefined) {
      updates.push(`quantity = $${paramCount}`);
      params.push(data.quantity);
      paramCount++;
    }
    if (data.productionDate !== undefined) {
      updates.push(`production_date = $${paramCount}`);
      params.push(data.productionDate || null);
      paramCount++;
    }
    if (data.expiryDate !== undefined) {
      updates.push(`expiry_date = $${paramCount}`);
      params.push(data.expiryDate || null);
      paramCount++;
    }
    if (data.assignedWorkerId !== undefined) {
      updates.push(`assigned_worker_id = $${paramCount}`);
      params.push(data.assignedWorkerId || null);
      paramCount++;
    }
    if (data.status) {
      updates.push(`status = $${paramCount}`);
      params.push(data.status);
      paramCount++;
    }

    if (updates.length === 0) {
      return next(createError('No fields to update', 400));
    }

    updates.push(`updated_at = NOW()`);
    params.push(req.params.id);

    const result = await pool.query(
      `UPDATE production_batches SET ${updates.join(', ')} WHERE id = $${paramCount} RETURNING *`,
      params
    );

    if (result.rows.length === 0) {
      return next(createError('Batch not found', 404));
    }

    res.json(result.rows[0]);
  } catch (error) {
    if (error instanceof z.ZodError) {
      return next(createError('Validation error: ' + error.errors[0].message, 400));
    }
    next(error);
  }
});

router.delete('/batches/:id', async (req, res, next) => {
  try {
    const result = await pool.query(
      `DELETE FROM production_batches WHERE id = $1 RETURNING id`,
      [req.params.id]
    );

    if (result.rows.length === 0) {
      return next(createError('Batch not found', 404));
    }

    res.json({ id: result.rows[0].id });
  } catch (error) {
    next(error);
  }
});

// Audit Logs
router.get('/audit-logs', async (req, res, next) => {
  try {
    const { page = 1, limit = 50, userId, action } = req.query;
    const offset = (Number(page) - 1) * Number(limit);

    let query = `
      SELECT al.*, u.email as user_email
      FROM audit_logs al
      LEFT JOIN users u ON al.user_id = u.id
      WHERE 1=1
    `;
    const params: any[] = [];
    let paramCount = 1;

    if (userId) {
      query += ` AND al.user_id = $${paramCount}`;
      params.push(userId);
      paramCount++;
    }

    if (action) {
      query += ` AND al.action ILIKE $${paramCount}`;
      params.push(`%${action}%`);
      paramCount++;
    }

    query += ` ORDER BY al.created_at DESC LIMIT $${paramCount} OFFSET $${paramCount + 1}`;
    params.push(Number(limit), offset);

    const result = await pool.query(query, params);
    res.json(result.rows);
  } catch (error) {
    next(error);
  }
});

// Inventory stats
router.get('/inventory/stats', async (req, res, next) => {
  try {
    const [productsResult, batchesResult, materialsResult, lowStockResult] = await Promise.all([
      pool.query('SELECT COUNT(*) as total_products FROM paint_products'),
      pool.query('SELECT COUNT(*) as total_batches FROM production_batches'),
      pool.query('SELECT COUNT(*) as total_materials FROM materials'),
      pool.query('SELECT COUNT(*) as low_stock FROM materials WHERE current_stock <= reorder_level'),
    ]);

    res.json({
      totalProducts: parseInt(productsResult.rows[0].total_products),
      totalBatches: parseInt(batchesResult.rows[0].total_batches),
      totalMaterials: parseInt(materialsResult.rows[0].total_materials),
      lowStockItems: parseInt(lowStockResult.rows[0].low_stock),
    });
  } catch (error) {
    next(error);
  }
});

// Materials
router.get('/materials', async (req, res, next) => {
  try {
    const { page = 1, limit = 50, search } = req.query;
    const offset = (Number(page) - 1) * Number(limit);

    let query = `
      SELECT id, name, unit, current_stock, reorder_level,
             (current_stock <= reorder_level) as low_stock
      FROM materials
      WHERE 1=1
    `;
    const params: any[] = [];
    let paramCount = 1;

    if (search) {
      query += ` AND name ILIKE $${paramCount}`;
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

router.post('/batches', async (req, res, next) => {
  try {
    const schema = z.object({
      batchNumber: z.string().min(1),
      productId: z.string().uuid(),
      quantity: z.coerce.number().nonnegative(),
      productionDate: z.string().optional(),
      expiryDate: z.string().optional(),
      assignedWorkerId: z.string().uuid().optional().nullable(),
      status: z.enum(['pending', 'in_progress', 'completed', 'approved', 'rejected']).optional(),
    });
    const data = schema.parse(req.body);

    const result = await pool.query(
      `INSERT INTO production_batches
        (batch_number, product_id, quantity, production_date, expiry_date, assigned_worker_id, status)
       VALUES ($1, $2, $3, $4, $5, $6, $7)
       RETURNING *`,
      [
        data.batchNumber,
        data.productId,
        data.quantity,
        data.productionDate ?? null,
        data.expiryDate ?? null,
        data.assignedWorkerId ?? null,
        data.status ?? 'pending',
      ]
    );

    res.status(201).json(result.rows[0]);
  } catch (error) {
    if (error instanceof z.ZodError) {
      return next(createError('Validation error: ' + error.errors[0].message, 400));
    }
    next(error);
  }
});

router.post('/materials', async (req, res, next) => {
  try {
    const schema = z.object({
      sku: z.string().min(1).optional(),
      name: z.string().min(1),
      unit: z.string().min(1),
      currentStock: z.coerce.number().nonnegative().optional(),
      reorderLevel: z.coerce.number().nonnegative().optional(),
    });
    const data = schema.parse(req.body);

    const includeSku = await hasMaterialsSkuColumn();
    const columns = [
      ...(includeSku ? ['sku'] : []),
      'name',
      'unit',
      'current_stock',
      'reorder_level',
    ];
    const values = [
      ...(includeSku ? [data.sku?.trim() || generateMaterialSku(data.name)] : []),
      data.name,
      data.unit,
      data.currentStock ?? 0,
      data.reorderLevel ?? 0,
    ];
    const placeholders = values.map((_, index) => `$${index + 1}`).join(', ');

    const result = await pool.query(
      `INSERT INTO materials (${columns.join(', ')})
       VALUES (${placeholders})
       RETURNING *`,
      values
    );

    res.status(201).json(result.rows[0]);
  } catch (error) {
    if (error instanceof z.ZodError) {
      return next(createError('Validation error: ' + error.errors[0].message, 400));
    }
    next(error);
  }
});

router.put('/materials/:id', async (req, res, next) => {
  try {
    const schema = z.object({
      name: z.string().min(1).optional(),
      unit: z.string().min(1).optional(),
      currentStock: z.coerce.number().nonnegative().optional(),
      reorderLevel: z.coerce.number().nonnegative().optional(),
    });
    const data = schema.parse(req.body);

    const updates: string[] = [];
    const params: any[] = [];
    let paramCount = 1;

    if (data.name) {
      updates.push(`name = $${paramCount}`);
      params.push(data.name);
      paramCount++;
    }
    if (data.unit) {
      updates.push(`unit = $${paramCount}`);
      params.push(data.unit);
      paramCount++;
    }
    if (data.currentStock !== undefined) {
      updates.push(`current_stock = $${paramCount}`);
      params.push(data.currentStock);
      paramCount++;
    }
    if (data.reorderLevel !== undefined) {
      updates.push(`reorder_level = $${paramCount}`);
      params.push(data.reorderLevel);
      paramCount++;
    }

    if (updates.length === 0) {
      return next(createError('No fields to update', 400));
    }

    updates.push(`updated_at = NOW()`);
    params.push(req.params.id);

    const result = await pool.query(
      `UPDATE materials SET ${updates.join(', ')} WHERE id = $${paramCount} RETURNING *`,
      params
    );

    if (result.rows.length === 0) {
      return next(createError('Material not found', 404));
    }

    res.json(result.rows[0]);
  } catch (error) {
    if (error instanceof z.ZodError) {
      return next(createError('Validation error: ' + error.errors[0].message, 400));
    }
    next(error);
  }
});

// Products
router.get('/products', async (req, res, next) => {
  try {
    const { page = 1, limit = 20, category, search, active } = req.query;
    const offset = (Number(page) - 1) * Number(limit);

    let query = `
      SELECT id, sku, name, color_code, unit_price, unit_size, category, is_active
      FROM paint_products
      WHERE 1=1
    `;
    const params: any[] = [];
    let paramCount = 1;

    if (category) {
      query += ` AND category = $${paramCount}`;
      params.push(category);
      paramCount++;
    }
    if (active !== undefined) {
      query += ` AND is_active = $${paramCount}`;
      params.push(active === 'true');
      paramCount++;
    }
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

router.post('/products', async (req, res, next) => {
  try {
    const schema = z.object({
      sku: z.string().min(1),
      name: z.string().min(1),
      colorCode: z.string().optional(),
      unitPrice: z.coerce.number().nonnegative().optional(),
      unitSize: z.string().optional(),
      category: z.string().optional(),
      description: z.string().optional(),
      formulation: z.string().optional(),
      isActive: z.boolean().optional(),
    });
    const data = schema.parse(req.body);

    const [includeDescription, includeFormulation] = await Promise.all([
      hasPaintProductDescriptionColumn(),
      hasPaintProductFormulationColumn(),
    ]);
    const columns = [
      'sku',
      'name',
      'color_code',
      'unit_price',
      'unit_size',
      'category',
      ...(includeFormulation ? ['formulation'] : []),
      ...(includeDescription ? ['description'] : []),
      'is_active',
    ];
    const values = [
      data.sku,
      data.name,
      data.colorCode ?? null,
      data.unitPrice ?? 0,
      data.unitSize ?? null,
      data.category ?? null,
      ...(includeFormulation ? [await normalizeFormulationValue(data.formulation)] : []),
      ...(includeDescription ? [data.description ?? null] : []),
      data.isActive ?? true,
    ];
    const placeholders = values.map((_, index) => `$${index + 1}`).join(', ');

    const result = await pool.query(
      `INSERT INTO paint_products (${columns.join(', ')})
       VALUES (${placeholders})
       RETURNING *`,
      values
    );

    res.status(201).json(result.rows[0]);
  } catch (error) {
    if (error instanceof z.ZodError) {
      return next(createError('Validation error: ' + error.errors[0].message, 400));
    }
    next(error);
  }
});

router.put('/products/:id', async (req, res, next) => {
  try {
    const schema = z.object({
      sku: z.string().min(1).optional(),
      name: z.string().min(1).optional(),
      colorCode: z.string().optional(),
      unitPrice: z.coerce.number().nonnegative().optional(),
      unitSize: z.string().optional(),
      category: z.string().optional(),
      description: z.string().optional(),
      formulation: z.string().optional(),
      isActive: z.boolean().optional(),
    });
    const data = schema.parse(req.body);

    const updates: string[] = [];
    const params: any[] = [];
    let paramCount = 1;

    if (data.sku) {
      updates.push(`sku = $${paramCount}`);
      params.push(data.sku);
      paramCount++;
    }
    if (data.name) {
      updates.push(`name = $${paramCount}`);
      params.push(data.name);
      paramCount++;
    }
    if (data.colorCode !== undefined) {
      updates.push(`color_code = $${paramCount}`);
      params.push(data.colorCode);
      paramCount++;
    }
    if (data.unitPrice !== undefined) {
      updates.push(`unit_price = $${paramCount}`);
      params.push(data.unitPrice);
      paramCount++;
    }
    if (data.unitSize !== undefined) {
      updates.push(`unit_size = $${paramCount}`);
      params.push(data.unitSize);
      paramCount++;
    }
    if (data.category !== undefined) {
      updates.push(`category = $${paramCount}`);
      params.push(data.category);
      paramCount++;
    }
    if (data.formulation !== undefined && (await hasPaintProductFormulationColumn())) {
      updates.push(`formulation = $${paramCount}`);
      params.push(await normalizeFormulationValue(data.formulation));
      paramCount++;
    }
    if (data.description !== undefined && (await hasPaintProductDescriptionColumn())) {
      updates.push(`description = $${paramCount}`);
      params.push(data.description);
      paramCount++;
    }
    if (data.isActive !== undefined) {
      updates.push(`is_active = $${paramCount}`);
      params.push(data.isActive);
      paramCount++;
    }

    if (updates.length === 0) {
      return next(createError('No fields to update', 400));
    }

    updates.push(`updated_at = NOW()`);
    params.push(req.params.id);

    const result = await pool.query(
      `UPDATE paint_products SET ${updates.join(', ')} WHERE id = $${paramCount} RETURNING *`,
      params
    );

    if (result.rows.length === 0) {
      return next(createError('Product not found', 404));
    }

    res.json(result.rows[0]);
  } catch (error) {
    if (error instanceof z.ZodError) {
      return next(createError('Validation error: ' + error.errors[0].message, 400));
    }
    next(error);
  }
});

router.delete('/products/:id', async (req, res, next) => {
  try {
    const result = await pool.query(
      `DELETE FROM paint_products WHERE id = $1 RETURNING *`,
      [req.params.id]
    );

    if (result.rows.length === 0) {
      return next(createError('Product not found', 404));
    }

    res.json({ message: 'Product deleted' });
  } catch (error) {
    next(error);
  }
});

router.put('/pricing/:id', async (req, res, next) => {
  try {
    const schema = z.object({
      unit_price: z.coerce.number().nonnegative(),
    });
    const data = schema.parse(req.body);

    const result = await pool.query(
      `UPDATE paint_products SET unit_price = $1, updated_at = NOW() WHERE id = $2 RETURNING *`,
      [data.unit_price, req.params.id]
    );

    if (result.rows.length === 0) {
      return next(createError('Product not found', 404));
    }

    res.json(result.rows[0]);
  } catch (error) {
    if (error instanceof z.ZodError) {
      return next(createError('Validation error: ' + error.errors[0].message, 400));
    }
    next(error);
  }
});

// Pricing
router.put('/pricing/:id', async (req, res, next) => {
  try {
    const schema = z.object({
      unit_price: z.number().nonnegative(),
    });
    const data = schema.parse(req.body);

    const result = await pool.query(
      `UPDATE paint_products SET unit_price = $1, updated_at = NOW() WHERE id = $2 RETURNING *`,
      [data.unit_price, req.params.id]
    );

    if (result.rows.length === 0) {
      return next(createError('Product not found', 404));
    }

    res.json(result.rows[0]);
  } catch (error) {
    if (error instanceof z.ZodError) {
      return next(createError('Validation error: ' + error.errors[0].message, 400));
    }
    next(error);
  }
});

// Analytics
router.get('/analytics/dashboard', async (req, res, next) => {
  try {
    const now = Date.now();
    if (analyticsCache.data && now - analyticsCache.timestamp < ANALYTICS_TTL_MS) {
      return res.json(analyticsCache.data);
    }

    const [productionStats, salesStats, paymentStats] = await Promise.all([
      pool.query(`
        SELECT 
          COUNT(*) as total_batches,
          COUNT(*) FILTER (WHERE status = 'completed') as completed_batches,
          COUNT(*) FILTER (WHERE status = 'pending') as pending_batches,
          SUM(quantity) FILTER (WHERE status = 'completed') as total_quantity
        FROM production_batches
        WHERE created_at >= NOW() - INTERVAL '30 days'
      `),
      pool.query(`
        SELECT 
          COUNT(*) as total_orders,
          SUM(total_amount) as total_revenue,
          COUNT(*) FILTER (WHERE status = 'paid') as paid_orders
        FROM orders
        WHERE created_at >= NOW() - INTERVAL '30 days'
      `),
      pool.query(`
        SELECT 
          COUNT(*) as total_transactions,
          SUM(amount) FILTER (WHERE status = 'completed') as total_payments,
          COUNT(*) FILTER (WHERE status = 'completed') as completed_transactions
        FROM payment_transactions
        WHERE created_at >= NOW() - INTERVAL '30 days'
      `),
    ]);

    const payload = {
      production: productionStats.rows[0],
      sales: salesStats.rows[0],
      payments: paymentStats.rows[0],
    };

    analyticsCache.data = payload;
    analyticsCache.timestamp = now;

    res.json(payload);
  } catch (error) {
    next(error);
  }
});

export default router;
