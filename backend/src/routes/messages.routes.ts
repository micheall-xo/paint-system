import { Router } from 'express';
import { z } from 'zod';
import { authenticate } from '../middleware/auth.middleware';
import { createError } from '../middleware/error.middleware';
import messageService from '../services/message.service';

const router = Router();

const createConversationSchema = z.object({
  participantId: z.string().uuid(),
});

const sendMessageSchema = z.object({
  body: z.string().trim().min(1).max(2000),
});

router.use(authenticate);

router.get('/contacts', async (req: any, res, next) => {
  try {
    const search = typeof req.query.search === 'string' ? req.query.search : undefined;
    const contacts = await messageService.listContacts(req.user.userId, search);
    res.json(contacts);
  } catch (error) {
    next(error);
  }
});

router.get('/conversations', async (req: any, res, next) => {
  try {
    const payload = await messageService.listConversations(req.user.userId);
    res.json(payload);
  } catch (error) {
    next(error);
  }
});

router.post('/conversations', async (req: any, res, next) => {
  try {
    const data = createConversationSchema.parse(req.body);
    const conversation = await messageService.getOrCreateDirectConversation(req.user.userId, data.participantId);
    res.status(201).json(conversation);
  } catch (error: any) {
    if (error instanceof z.ZodError) {
      return next(createError(`Validation error: ${error.errors[0]?.message || 'invalid conversation request'}`, 400));
    }
    next(error);
  }
});

router.get('/conversations/:id/messages', async (req: any, res, next) => {
  try {
    const limit = Number(req.query.limit || 100);
    const messages = await messageService.getConversationMessages(req.user.userId, req.params.id, limit);
    res.json(messages);
  } catch (error) {
    next(error);
  }
});

router.patch('/conversations/:id/read', async (req: any, res, next) => {
  try {
    const result = await messageService.markConversationRead(req.user.userId, req.params.id);
    res.json(result);
  } catch (error) {
    next(error);
  }
});

router.post('/conversations/:id/messages', async (req: any, res, next) => {
  try {
    const data = sendMessageSchema.parse(req.body);
    const message = await messageService.sendMessage(req.user.userId, req.params.id, data.body);
    res.status(201).json(message);
  } catch (error: any) {
    if (error instanceof z.ZodError) {
      return next(createError(`Validation error: ${error.errors[0]?.message || 'invalid message body'}`, 400));
    }
    next(error);
  }
});

export default router;
