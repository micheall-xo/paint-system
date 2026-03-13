import { Router } from 'express';
import { z } from 'zod';
import { authenticate, requireRole } from '../middleware/auth.middleware';
import { pool } from '../config/database';
import { createError } from '../middleware/error.middleware';
import ledgerService from '../services/ledger.service';

const router = Router();

router.use(authenticate);

router.post('/offline/actions', async (req: any, res, next) => {
  try {
    const schema = z.object({
      events: z.array(
        z.object({
          eventType: z.string().min(1),
          payload: z.record(z.any()),
          occurredAt: z.string().datetime(),
        })
      ).min(1),
    });
    const data = schema.parse(req.body);

    const inserted: any[] = [];
    for (const event of data.events) {
      const result = await pool.query(
        `INSERT INTO offline_sync_events (user_id, event_type, payload, occurred_at)
         VALUES ($1, $2, $3::jsonb, $4)
         RETURNING *`,
        [req.user.userId, event.eventType, JSON.stringify(event.payload || {}), event.occurredAt]
      );
      inserted.push(result.rows[0]);
    }

    await ledgerService.createTransaction(
      'offline_sync_received',
      'offline_sync_events',
      inserted[0].id,
      { totalEvents: inserted.length },
      req.user.userId
    );

    res.status(201).json({
      syncedCount: inserted.length,
      events: inserted,
    });
  } catch (error) {
    if (error instanceof z.ZodError) {
      return next(createError(error.errors[0].message, 400));
    }
    next(error);
  }
});

router.get('/offline/actions', requireRole('admin', 'manager'), async (req, res, next) => {
  try {
    const { page = 1, limit = 50 } = req.query;
    const offset = (Number(page) - 1) * Number(limit);
    const result = await pool.query(
      `SELECT ose.*, u.email
       FROM offline_sync_events ose
       LEFT JOIN users u ON u.id = ose.user_id
       ORDER BY ose.received_at DESC
       LIMIT $1 OFFSET $2`,
      [Number(limit), offset]
    );
    res.json(result.rows);
  } catch (error) {
    next(error);
  }
});

export default router;
