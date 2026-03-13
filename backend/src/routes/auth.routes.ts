import { Router } from 'express';
import authService from '../services/auth.service';
import { authenticate } from '../middleware/auth.middleware';
import { authRateLimiter } from '../middleware/rateLimiter.middleware';
import { createError } from '../middleware/error.middleware';
import { z } from 'zod';
import { pool } from '../config/database';

const router = Router();

const registerSchema = z.object({
  email: z.string().email(),
  password: z.string().min(8),
  firstName: z.string().min(1),
  lastName: z.string().min(1),
  phone: z.string().optional(),
});

const loginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(1),
});

type RegisterPayload = z.infer<typeof registerSchema>;
type LoginPayload = z.infer<typeof loginSchema>;

// Public registration: force role to "customer"
router.post('/register', authRateLimiter, async (req, res, next) => {
  try {
    const data: RegisterPayload = registerSchema.parse(req.body);
    const result = await authService.register({
      ...data,
      role: 'customer',
    });
    res.status(201).json(result);
  } catch (error: any) {
    if (error instanceof z.ZodError) {
      return next(createError('Validation error: ' + error.errors[0].message, 400));
    }
    next(error);
  }
});

// Login
router.post('/login', authRateLimiter, async (req, res, next) => {
  try {
    const data: LoginPayload = loginSchema.parse(req.body);
    const result = await authService.login(data);
    res.json(result);
  } catch (error: any) {
    if (error instanceof z.ZodError) {
      return next(createError('Validation error: ' + error.errors[0].message, 400));
    }
    next(error);
  }
});

// Logout
router.post('/logout', authenticate, async (req: any, res, next) => {
  try {
    const token = req.headers.authorization?.substring(7);
    if (token) {
      await authService.logout(token);
    }
    res.json({ message: 'Logged out successfully' });
  } catch (error) {
    next(error);
  }
});

// Refresh token
router.post('/refresh', async (req, res, next) => {
  try {
    const { refreshToken } = req.body;
    if (!refreshToken) {
      return next(createError('Refresh token required', 400));
    }
    const tokens = await authService.refreshToken(refreshToken);
    res.json(tokens);
  } catch (error) {
    next(error);
  }
});

// Get current user
router.get('/me', authenticate, async (req: any, res, next) => {
  try {
    const result = await pool.query(
      'SELECT id, email, role, first_name, last_name, phone, created_at FROM users WHERE id = $1',
      [req.user.userId]
    );
    if (result.rows.length === 0) {
      return next(createError('User not found', 404));
    }

    res.json({ user: result.rows[0] });
  } catch (error) {
    next(error);
  }
});

export default router;
