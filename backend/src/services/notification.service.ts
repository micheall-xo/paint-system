import { pool } from '../config/database';
import realtimeService from './realtime.service';
import { logger } from '../utils/logger';

type NotificationCategory =
  | 'general'
  | 'task'
  | 'order'
  | 'payment'
  | 'batch'
  | 'quality'
  | 'message'
  | 'delivery';

export interface NotificationRecord {
  id: string;
  user_id: string;
  title: string;
  message: string;
  category: NotificationCategory;
  route: string | null;
  metadata: Record<string, unknown>;
  source_type: string | null;
  source_id: string | null;
  is_read: boolean;
  read_at: string | null;
  created_by: string | null;
  created_at: string;
}

export interface CreateNotificationInput {
  userId: string;
  title: string;
  message: string;
  category?: NotificationCategory;
  route?: string | null;
  metadata?: Record<string, unknown>;
  sourceType?: string | null;
  sourceId?: string | null;
  createdBy?: string | null;
}

export interface PushSubscriptionInput {
  endpoint: string;
  keys: {
    p256dh: string;
    auth: string;
  };
}

let cachedWebPushModule: any | null | undefined;
let vapidConfigured = false;

const loadWebPushModule = () => {
  if (cachedWebPushModule !== undefined) {
    return cachedWebPushModule;
  }

  try {
    cachedWebPushModule = require('web-push');
  } catch (error) {
    cachedWebPushModule = null;
    logger.warn('web-push package is not installed, push delivery is disabled');
  }

  return cachedWebPushModule;
};

const getPushRuntime = () => {
  const publicKey = process.env.VAPID_PUBLIC_KEY;
  const privateKey = process.env.VAPID_PRIVATE_KEY;
  const subject = process.env.VAPID_SUBJECT || 'mailto:support@example.com';

  if (!publicKey || !privateKey) {
    return null;
  }

  const webPush = loadWebPushModule();
  if (!webPush) {
    return null;
  }

  if (!vapidConfigured) {
    webPush.setVapidDetails(subject, publicKey, privateKey);
    vapidConfigured = true;
  }

  return {
    publicKey,
    webPush,
  };
};

class NotificationService {
  async listForUser(userId: string, options?: { page?: number; limit?: number; unreadOnly?: boolean }) {
    const page = Math.max(1, options?.page || 1);
    const limit = Math.min(100, Math.max(1, options?.limit || 25));
    const unreadOnly = Boolean(options?.unreadOnly);
    const offset = (page - 1) * limit;

    const notificationsPromise = unreadOnly
      ? pool.query<NotificationRecord>(
          `SELECT *
           FROM notifications
           WHERE user_id = $1 AND is_read = false
           ORDER BY created_at DESC
           LIMIT $2 OFFSET $3`,
          [userId, limit, offset]
        )
      : pool.query<NotificationRecord>(
          `SELECT *
           FROM notifications
           WHERE user_id = $1
           ORDER BY created_at DESC
           LIMIT $2 OFFSET $3`,
          [userId, limit, offset]
        );

    const summaryPromise = pool.query(
      `SELECT
         COUNT(*) AS total_count,
         COUNT(*) FILTER (WHERE is_read = false) AS unread_count
       FROM notifications
       WHERE user_id = $1`,
      [userId]
    );

    const [notificationsResult, summaryResult] = await Promise.all([notificationsPromise, summaryPromise]);
    const summary = summaryResult.rows[0] || {};

    return {
      notifications: notificationsResult.rows,
      unreadCount: Number(summary.unread_count || 0),
      totalCount: Number(summary.total_count || 0),
      page,
      limit,
    };
  }

  async markAsRead(userId: string, notificationId: string) {
    const result = await pool.query<NotificationRecord>(
      `UPDATE notifications
       SET is_read = true,
           read_at = COALESCE(read_at, NOW())
       WHERE id = $1 AND user_id = $2
       RETURNING *`,
      [notificationId, userId]
    );

    return result.rows[0] || null;
  }

  async markAllAsRead(userId: string) {
    const result = await pool.query(
      `UPDATE notifications
       SET is_read = true,
           read_at = COALESCE(read_at, NOW())
       WHERE user_id = $1 AND is_read = false`,
      [userId]
    );

    return {
      updatedCount: result.rowCount || 0,
    };
  }

  async createNotification(input: CreateNotificationInput) {
    const created = await this.createNotifications([input]);
    return created[0] || null;
  }

  async createNotifications(inputs: CreateNotificationInput[]) {
    const payloads = inputs.filter((input) => Boolean(input.userId && input.title && input.message));
    if (payloads.length === 0) {
      return [] as NotificationRecord[];
    }

    const params: Array<string | null> = [];
    const placeholders = payloads.map((input, index) => {
      const base = index * 9;
      params.push(
        input.userId,
        input.title,
        input.message,
        input.category || 'general',
        input.route || null,
        JSON.stringify(input.metadata || {}),
        input.sourceType || null,
        input.sourceId || null,
        input.createdBy || null
      );
      return `($${base + 1}, $${base + 2}, $${base + 3}, $${base + 4}, $${base + 5}, $${base + 6}::jsonb, $${base + 7}, $${base + 8}, $${base + 9})`;
    });

    const result = await pool.query<NotificationRecord>(
      `INSERT INTO notifications
         (user_id, title, message, category, route, metadata, source_type, source_id, created_by)
       VALUES ${placeholders.join(', ')}
       RETURNING *`,
      params
    );

    for (const notification of result.rows) {
      realtimeService.emitToUser(notification.user_id, 'notification.created', notification);
    }

    await this.sendPushNotifications(result.rows);

    return result.rows;
  }

  async createNotificationsForRoles(
    roles: string[],
    payload: Omit<CreateNotificationInput, 'userId'>,
    options?: { excludeUserIds?: string[] }
  ) {
    if (roles.length === 0) {
      return [] as NotificationRecord[];
    }

    const usersResult = await pool.query<{ id: string }>(
      `SELECT id
       FROM users
       WHERE role = ANY($1)
         AND is_active = true`,
      [roles]
    );

    const excluded = new Set(options?.excludeUserIds || []);
    const inputs = usersResult.rows
      .map((row) => row.id)
      .filter((userId) => !excluded.has(userId))
      .map((userId) => ({ userId, ...payload }));

    return this.createNotifications(inputs);
  }

  async upsertPushSubscription(userId: string, subscription: PushSubscriptionInput, userAgent?: string) {
    await pool.query(
      `INSERT INTO push_subscriptions
         (user_id, endpoint, p256dh, auth, user_agent, last_seen_at, updated_at)
       VALUES ($1, $2, $3, $4, $5, NOW(), NOW())
       ON CONFLICT (endpoint)
       DO UPDATE SET
         user_id = EXCLUDED.user_id,
         p256dh = EXCLUDED.p256dh,
         auth = EXCLUDED.auth,
         user_agent = EXCLUDED.user_agent,
         last_seen_at = NOW(),
         updated_at = NOW()`,
      [userId, subscription.endpoint, subscription.keys.p256dh, subscription.keys.auth, userAgent || null]
    );

    return { ok: true };
  }

  async deletePushSubscription(userId: string, endpoint: string) {
    const result = await pool.query(
      `DELETE FROM push_subscriptions
       WHERE user_id = $1 AND endpoint = $2`,
      [userId, endpoint]
    );

    return {
      deleted: (result.rowCount || 0) > 0,
    };
  }

  getPushConfig() {
    const runtime = getPushRuntime();

    return {
      supported: Boolean(runtime?.publicKey),
      publicKey: runtime?.publicKey || null,
    };
  }

  private async sendPushNotifications(notifications: NotificationRecord[]) {
    const runtime = getPushRuntime();
    if (!runtime || notifications.length === 0) {
      return;
    }

    const userIds = Array.from(new Set(notifications.map((notification) => notification.user_id)));
    const subscriptionsResult = await pool.query<{
      user_id: string;
      endpoint: string;
      p256dh: string;
      auth: string;
    }>(
      `SELECT user_id, endpoint, p256dh, auth
       FROM push_subscriptions
       WHERE user_id = ANY($1)`,
      [userIds]
    );

    if (subscriptionsResult.rows.length === 0) {
      return;
    }

    const subscriptionsByUser = new Map<string, Array<{ endpoint: string; p256dh: string; auth: string }>>();
    for (const row of subscriptionsResult.rows) {
      const list = subscriptionsByUser.get(row.user_id) || [];
      list.push({
        endpoint: row.endpoint,
        p256dh: row.p256dh,
        auth: row.auth,
      });
      subscriptionsByUser.set(row.user_id, list);
    }

    const deliveries = notifications.flatMap((notification) => {
      const subscriptions = subscriptionsByUser.get(notification.user_id) || [];
      return subscriptions.map((subscription) => this.sendPushDelivery(runtime.webPush, notification, subscription));
    });

    await Promise.allSettled(deliveries);
  }

  private async sendPushDelivery(
    webPush: any,
    notification: NotificationRecord,
    subscription: { endpoint: string; p256dh: string; auth: string }
  ) {
    try {
      await webPush.sendNotification(
        {
          endpoint: subscription.endpoint,
          keys: {
            p256dh: subscription.p256dh,
            auth: subscription.auth,
          },
        },
        JSON.stringify({
          title: notification.title,
          body: notification.message,
          tag: notification.id,
          data: {
            notificationId: notification.id,
            route: notification.route,
            category: notification.category,
            sourceType: notification.source_type,
            sourceId: notification.source_id,
          },
        })
      );
    } catch (error: any) {
      const statusCode = Number(error?.statusCode || 0);
      if (statusCode === 404 || statusCode === 410) {
        await pool.query('DELETE FROM push_subscriptions WHERE endpoint = $1', [subscription.endpoint]);
        return;
      }

      logger.warn('Push delivery failed', {
        notificationId: notification.id,
        endpoint: subscription.endpoint,
        statusCode: error?.statusCode,
        body: error?.body,
      });
    }
  }
}

export default new NotificationService();
