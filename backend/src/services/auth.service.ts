import jwt, { SignOptions } from 'jsonwebtoken';
import { pool } from '../config/database';
import { hashPassword, comparePassword, generateTokenHash } from '../utils/hashing.util';
import { getRedisClient } from '../config/redis';
import { createError } from '../middleware/error.middleware';
import { v4 as uuidv4 } from 'uuid';


function parseExpiresIn(
  value: string | undefined
): SignOptions['expiresIn'] {
  if (!value) return undefined;

  // numeric seconds (e.g. "900")
  if (!isNaN(Number(value))) {
    return Number(value);
  }

  // duration string (e.g. "15m", "7d")
  return value as SignOptions['expiresIn'];
}


export interface RegisterData {
  email: string;
  password: string;
  firstName: string;
  lastName: string;
  phone?: string;
  role: 'admin' | 'manager' | 'worker' | 'customer' | 'driver' | 'technician' | 'qc_technician';
}

export interface LoginData {
  email: string;
  password: string;
}

export interface TokenPair {
  accessToken: string;
  refreshToken: string;
}

export class AuthService {
  async register(data: RegisterData): Promise<{ userId: string; tokens: TokenPair }> {
    const { email, password, firstName, lastName, phone, role } = data;

    // Check if user exists
    const existingUser = await pool.query(
      'SELECT id FROM users WHERE email = $1',
      [email.toLowerCase()]
    );

    if (existingUser.rows.length > 0) {
      throw createError('User with this email already exists', 409);
    }

    // Hash password
    const passwordHash = await hashPassword(password);

    // Create user
    const result = await pool.query(
      `INSERT INTO users (email, password_hash, first_name, last_name, phone, role)
       VALUES ($1, $2, $3, $4, $5, $6)
       RETURNING id, email, role, first_name, last_name`,
      [email.toLowerCase(), passwordHash, firstName, lastName, phone || null, role]
    );

    const user = result.rows[0];

    // Generate tokens
    const tokens = await this.generateTokens(user.id, user.email, user.role);

    return {
      userId: user.id,
      tokens,
    };
  }

  async login(data: LoginData): Promise<{ user: any; tokens: TokenPair }> {
    const { email, password } = data;

    // Find user
    const result = await pool.query(
      'SELECT id, email, password_hash, role, first_name, last_name, is_active FROM users WHERE email = $1',
      [email.toLowerCase()]
    );

    if (result.rows.length === 0) {
      throw createError('Invalid email or password', 401);
    }

    const user = result.rows[0];

    if (!user.is_active) {
      throw createError('Account is suspended', 403);
    }

    // Verify password
    const isValid = await comparePassword(password, user.password_hash);

    if (!isValid) {
      throw createError('Invalid email or password', 401);
    }

    // Generate tokens
    const tokens = await this.generateTokens(user.id, user.email, user.role);

    return {
      user: {
        id: user.id,
        email: user.email,
        role: user.role,
        firstName: user.first_name,
        lastName: user.last_name,
      },
      tokens,
    };
  }

  async logout(token: string): Promise<void> {
    const redis = await getRedisClient();
    if (!redis) {
      return;
    }

    const jwtSecret = process.env.JWT_SECRET;
    if (!jwtSecret) return;

    try {
      const decoded = jwt.verify(token, jwtSecret) as { exp: number };
      const ttl = decoded.exp - Math.floor(Date.now() / 1000);
      const tokenHash = generateTokenHash(token);

      if (ttl > 0) {
        await redis.setEx(`blacklist:${tokenHash}`, ttl, '1');
      }
    } catch (error) {
      // Token already expired or invalid
    }
  }

  async refreshToken(refreshToken: string): Promise<TokenPair> {
    const jwtRefreshSecret = process.env.JWT_REFRESH_SECRET;
    
    if (!jwtRefreshSecret) {
      throw createError('Refresh token secret not configured', 500);
    }

    try {
      const decoded = jwt.verify(refreshToken, jwtRefreshSecret) as {
        userId: string;
        email: string;
        role: string;
      };

      // Verify user still exists and is active
      const result = await pool.query(
        'SELECT id, email, role, is_active FROM users WHERE id = $1',
        [decoded.userId]
      );

      if (result.rows.length === 0 || !result.rows[0].is_active) {
        throw createError('User not found or inactive', 401);
      }

      const user = result.rows[0];
      return await this.generateTokens(user.id, user.email, user.role);
    } catch (error: any) {
      throw createError('Invalid refresh token', 401);
    }
  }

  private async generateTokens(
    userId: string,
    email: string,
    role: string
  ): Promise<TokenPair> {
    const jwtSecret = process.env.JWT_SECRET;
    const jwtRefreshSecret = process.env.JWT_REFRESH_SECRET;
    const jwtExpiresIn = process.env.JWT_EXPIRES_IN || '15m';
    const jwtRefreshExpiresIn = process.env.JWT_REFRESH_EXPIRES_IN || '7d';

    if (!jwtSecret || !jwtRefreshSecret) {
      throw createError('JWT secrets not configured', 500);
    }

    // TypeScript needs explicit string types after null check
    const secret: string = jwtSecret;
    const refreshSecret: string = jwtRefreshSecret;

    const accessTokenOptions: SignOptions = {
      expiresIn: parseExpiresIn(jwtExpiresIn),
    };
    
    const refreshTokenOptions: SignOptions = {
      expiresIn: parseExpiresIn(jwtRefreshExpiresIn),
    };
    

    const accessToken = jwt.sign(
      { userId, email, role },
      secret,
      accessTokenOptions
    );

    const refreshToken = jwt.sign(
      { userId, email, role },
      refreshSecret,
      refreshTokenOptions
    );

    return { accessToken, refreshToken };
  }

  private async createSession(
    userId: string,
    token: string,
    ipAddress?: string,
    deviceInfo?: string
  ): Promise<void> {
    const tokenHash = generateTokenHash(token);
    const expiresAt = new Date();
    expiresAt.setMinutes(expiresAt.getMinutes() + 15); // 15 minutes

    await pool.query(
      `INSERT INTO user_sessions (user_id, token_hash, device_info, ip_address, expires_at)
       VALUES ($1, $2, $3, $4, $5)`,
      [userId, tokenHash, deviceInfo ? JSON.stringify({ userAgent: deviceInfo }) : null, ipAddress, expiresAt]
    );
  }
}

export default new AuthService();
