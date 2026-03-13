import { Request, Response, NextFunction } from 'express';
import jwt from 'jsonwebtoken';
import { pool } from '../config/database';
import { createError } from './error.middleware';
import { getRedisClient } from '../config/redis';
import { generateTokenHash } from '../utils/hashing.util';

export interface AuthRequest extends Request {
  user?: {
    userId: string;
    role: string;
    email: string;
  };
}

export interface AuthenticatedUser {
  userId: string;
  role: string;
  email: string;
}

type DbUser = {
  id: string;
  email: string;
  role: string;
  is_active: boolean;
};

export const authenticate = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction
) => {
  try {
    const authHeader = req.headers.authorization;

    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      throw createError('Authentication required', 401);
    }

    req.user = await authenticateAccessToken(authHeader.substring(7));

    next();
  } catch (error: any) {
    if (error?.name === 'JsonWebTokenError' || error?.name === 'TokenExpiredError') {
      return next(createError('Invalid or expired token', 401));
    }
    next(error);
  }
};

export const authenticateAccessToken = async (token: string): Promise<AuthenticatedUser> => {
  const jwtSecret = process.env.JWT_SECRET;

  if (!jwtSecret) {
    throw createError('JWT secret not configured', 500);
  }

  const decoded = jwt.verify(token, jwtSecret) as {
    userId: string;
    role: string;
    email: string;
    iat: number;
    exp: number;
  };

  const redis = await getRedisClient();
  if (redis) {
    const tokenHash = generateTokenHash(token);
    const isBlacklisted = await redis.get(`blacklist:${tokenHash}`);
    if (isBlacklisted) {
      throw createError('Token has been revoked', 401);
    }
  }

  const result = await pool.query<DbUser>(
    `SELECT id, email, role, is_active
     FROM users
     WHERE id = $1
     LIMIT 1`,
    [decoded.userId]
  );

  const user = result.rows[0];

  if (!user) {
    throw createError('User not found', 401);
  }

  if (!user.is_active) {
    throw createError('User account is suspended', 403);
  }

  return {
    userId: user.id,
    role: user.role,
    email: user.email,
  };
};

export const requireRole = (...allowedRoles: string[]) => {
  return (req: AuthRequest, res: Response, next: NextFunction) => {
    if (!req.user) return next(createError('Authentication required', 401));
    if (!allowedRoles.includes(req.user.role)) {
      return next(createError('Insufficient permissions', 403));
    }
    next();
  };
};
