import { Router } from 'express';
import { authenticate, requireRole } from '../middleware/auth.middleware';
import { pool } from '../config/database';
import { createError } from '../middleware/error.middleware';
import notificationService from '../services/notification.service';

const router = Router();

router.use(authenticate);
router.use(requireRole('customer'));

// Dashboard summary
router.get('/dashboard', async (req: any, res, next) => {
  try {
    const [ordersResult, spentResult, lastOrderResult] = await Promise.all([
      pool.query('SELECT COUNT(*) as total_orders FROM orders WHERE customer_id = $1', [req.user.userId]),
      pool.query(
        `SELECT COALESCE(SUM(total_amount), 0) as total_spent
         FROM orders WHERE customer_id = $1 AND status IN ('paid','shipped','completed')`,
        [req.user.userId]
      ),
      pool.query(
        `SELECT id, order_number, created_at, status, total_amount
         FROM orders WHERE customer_id = $1 ORDER BY created_at DESC LIMIT 1`,
        [req.user.userId]
      ),
    ]);

    res.json({
      totalOrders: parseInt(ordersResult.rows[0].total_orders),
      totalSpent: Number(spentResult.rows[0].total_spent),
      lastOrder: lastOrderResult.rows[0] || null,
    });
  } catch (error) {
    next(error);
  }
});

// Get products
router.get('/products', async (req, res, next) => {
  try {
    const { page = 1, limit = 20, category, search } = req.query;
    const offset = (Number(page) - 1) * Number(limit);

    let query = `
      SELECT id, sku, name, color_code, unit_price, unit_size, category
      FROM paint_products
      WHERE is_active = true
    `;
    const params: any[] = [];
    let paramCount = 1;

    if (category) {
      query += ` AND category = $${paramCount}`;
      params.push(category);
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

router.get('/products/categories', async (req, res, next) => {
  try {
    const result = await pool.query(
      `SELECT DISTINCT category FROM paint_products WHERE is_active = true AND category IS NOT NULL ORDER BY category`
    );
    res.json(result.rows.map((row) => row.category));
  } catch (error) {
    next(error);
  }
});

router.get('/products/:id', async (req, res, next) => {
  try {
    const result = await pool.query(
      'SELECT * FROM paint_products WHERE id = $1 AND is_active = true',
      [req.params.id]
    );

    if (result.rows.length === 0) {
      return next(createError('Product not found', 404));
    }

    res.json(result.rows[0]);
  } catch (error) {
    next(error);
  }
});

// Get orders
router.get('/orders', async (req: any, res, next) => {
  try {
    const result = await pool.query(
      `SELECT o.*, 
              COUNT(oi.id) as item_count,
              SUM(oi.subtotal) as calculated_total
       FROM orders o
       LEFT JOIN order_items oi ON o.id = oi.order_id
       WHERE o.customer_id = $1
       GROUP BY o.id
       ORDER BY o.created_at DESC`,
      [req.user.userId]
    );

    res.json(result.rows);
  } catch (error) {
    next(error);
  }
});

router.get('/orders/:id', async (req: any, res, next) => {
  try {
    const orderResult = await pool.query(
      'SELECT * FROM orders WHERE id = $1 AND customer_id = $2',
      [req.params.id, req.user.userId]
    );

    if (orderResult.rows.length === 0) {
      return next(createError('Order not found', 404));
    }

    const itemsResult = await pool.query(
      `SELECT oi.*, p.name as product_name, p.sku
       FROM order_items oi
       JOIN paint_products p ON oi.product_id = p.id
       WHERE oi.order_id = $1`,
      [req.params.id]
    );

    res.json({
      ...orderResult.rows[0],
      items: itemsResult.rows,
    });
  } catch (error) {
    next(error);
  }
});

// Cancel order
router.put('/orders/:id/cancel', async (req: any, res, next) => {
  try {
    const result = await pool.query(
      `UPDATE orders SET status = 'cancelled', updated_at = NOW()
       WHERE id = $1 AND customer_id = $2 AND status = 'pending'
       RETURNING *`,
      [req.params.id, req.user.userId]
    );

    if (result.rows.length === 0) {
      return next(createError('Order not found or cannot be cancelled', 400));
    }

    await Promise.all([
      notificationService.createNotification({
        userId: req.user.userId,
        title: 'Order cancelled',
        message: `Your order ${result.rows[0].order_number} has been cancelled.`,
        category: 'order',
        route: '/customer/orders',
        sourceType: 'order',
        sourceId: result.rows[0].id,
        createdBy: req.user.userId,
      }),
      notificationService.createNotificationsForRoles(
        ['admin'],
        {
          title: 'Customer cancelled an order',
          message: `Order ${result.rows[0].order_number} was cancelled by the customer.`,
          category: 'order',
          route: '/admin',
          sourceType: 'order',
          sourceId: result.rows[0].id,
          createdBy: req.user.userId,
        }
      ),
    ]);

    res.json(result.rows[0]);
  } catch (error) {
    next(error);
  }
});

// Create order
router.post('/orders', async (req: any, res, next) => {
  try {
    const { items, shippingAddress } = req.body;

    if (!items || !Array.isArray(items) || items.length === 0) {
      return next(createError('Order items required', 400));
    }

    // Calculate total
    let totalAmount = 0;
    const orderItems = [];

    for (const item of items) {
      const productResult = await pool.query(
        'SELECT id, unit_price FROM paint_products WHERE id = $1 AND is_active = true',
        [item.productId]
      );

      if (productResult.rows.length === 0) {
        return next(createError(`Product ${item.productId} not found`, 404));
      }

      const product = productResult.rows[0];
      const subtotal = product.unit_price * item.quantity;
      totalAmount += subtotal;

      orderItems.push({
        productId: item.productId,
        batchId: item.batchId,
        quantity: item.quantity,
        unitPrice: product.unit_price,
        subtotal,
      });
    }

    // Generate order number
    const orderNumber = `ORD-${Date.now()}-${Math.random().toString(36).substr(2, 9).toUpperCase()}`;

    // Create order
    const orderResult = await pool.query(
      `INSERT INTO orders (order_number, customer_id, total_amount, shipping_address, status)
       VALUES ($1, $2, $3, $4, 'pending')
       RETURNING *`,
      [orderNumber, req.user.userId, totalAmount, JSON.stringify(shippingAddress || {})]
    );

    const order = orderResult.rows[0];

    // Create order items
    for (const item of orderItems) {
      await pool.query(
        `INSERT INTO order_items (order_id, product_id, batch_id, quantity, unit_price, subtotal)
         VALUES ($1, $2, $3, $4, $5, $6)`,
        [order.id, item.productId, item.batchId || null, item.quantity, item.unitPrice, item.subtotal]
      );
    }

    await Promise.all([
      notificationService.createNotification({
        userId: req.user.userId,
        title: 'Order received',
        message: `Order ${order.order_number} was created successfully.`,
        category: 'order',
        route: '/customer/orders',
        sourceType: 'order',
        sourceId: order.id,
        metadata: {
          totalAmount,
        },
        createdBy: req.user.userId,
      }),
      notificationService.createNotificationsForRoles(
        ['admin'],
        {
          title: 'New customer order',
          message: `A new order ${order.order_number} is waiting for processing.`,
          category: 'order',
          route: '/admin',
          sourceType: 'order',
          sourceId: order.id,
          metadata: {
            totalAmount,
          },
          createdBy: req.user.userId,
        }
      ),
    ]);

    res.status(201).json(order);
  } catch (error) {
    next(error);
  }
});

export default router;
