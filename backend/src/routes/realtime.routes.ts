import { Router } from 'express';
import { authenticateAccessToken } from '../middleware/auth.middleware';
import { createError } from '../middleware/error.middleware';
import realtimeService from '../services/realtime.service';

const router = Router();

router.get('/stream', async (req, res, next) => {
  try {
    const accessToken = typeof req.query.accessToken === 'string' ? req.query.accessToken : '';
    if (!accessToken) {
      throw createError('Authentication required', 401);
    }

    const user = await authenticateAccessToken(accessToken);
    const cleanup = realtimeService.subscribe(user.userId, res);

    req.on('close', cleanup);
    res.on('close', cleanup);
  } catch (error) {
    next(error);
  }
});

export default router;
