import { Router } from 'express';
import { z } from 'zod';
import { authenticate } from '../middleware/auth.middleware';
import { createError } from '../middleware/error.middleware';
import notificationService from '../services/notification.service';

const router = Router();

const pushSubscriptionSchema = z.object({
  subscription: z.object({
    endpoint: z.string().url(),
    keys: z.object({
      p256dh: z.string().min(1),
      auth: z.string().min(1),
    }),
  }),
});

const removeSubscriptionSchema = z.object({
  endpoint: z.string().url(),
});

type PushSubscriptionPayload = z.infer<typeof pushSubscriptionSchema>;
type RemoveSubscriptionPayload = z.infer<typeof removeSubscriptionSchema>;

router.use(authenticate);

router.get('/', async (req: any, res, next) => {
  try {
    const page = Number(req.query.page || 1);
    const limit = Number(req.query.limit || 25);
    const unreadOnly = req.query.unreadOnly === 'true';

    const payload = await notificationService.listForUser(req.user.userId, {
      page,
      limit,
      unreadOnly,
    });

    res.json(payload);
  } catch (error) {
    next(error);
  }
});

router.get('/push-config', async (req, res) => {
  res.json(notificationService.getPushConfig());
});

router.patch('/read-all', async (req: any, res, next) => {
  try {
    const result = await notificationService.markAllAsRead(req.user.userId);
    res.json(result);
  } catch (error) {
    next(error);
  }
});

router.patch('/:id/read', async (req: any, res, next) => {
  try {
    const notification = await notificationService.markAsRead(req.user.userId, req.params.id);
    if (!notification) {
      return next(createError('Notification not found', 404));
    }

    res.json(notification);
  } catch (error) {
    next(error);
  }
});

router.post('/subscriptions', async (req: any, res, next) => {
  try {
    const data: PushSubscriptionPayload = pushSubscriptionSchema.parse(req.body);
    const result = await notificationService.upsertPushSubscription(
      req.user.userId,
      data.subscription,
      req.get('user-agent')
    );
    res.status(201).json(result);
  } catch (error: any) {
    if (error instanceof z.ZodError) {
      return next(createError(`Validation error: ${error.errors[0]?.message || 'invalid subscription'}`, 400));
    }
    next(error);
  }
});

router.delete('/subscriptions', async (req: any, res, next) => {
  try {
    const data: RemoveSubscriptionPayload = removeSubscriptionSchema.parse(req.body);
    const result = await notificationService.deletePushSubscription(req.user.userId, data.endpoint);
    res.json(result);
  } catch (error: any) {
    if (error instanceof z.ZodError) {
      return next(createError(`Validation error: ${error.errors[0]?.message || 'invalid endpoint'}`, 400));
    }
    next(error);
  }
});

export default router;
