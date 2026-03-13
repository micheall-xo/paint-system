import { Response, NextFunction } from 'express';
import { pool } from '../config/database';
import { AuthRequest } from './auth.middleware';

export const auditLog = (req: AuthRequest, res: Response, next: NextFunction) => {
  // Runs after the response is fully sent
  res.on('finish', () => {
    // Only log sensitive actions for authenticated users
    if (!req.user) return;
    if (!isSensitiveAction(req.method, req.path)) return;

    // Fire-and-forget (do not block response)
    setImmediate(() => {
      (async () => {
        try {
          await pool.query(
            `INSERT INTO audit_logs (user_id, action, resource_type, resource_id, details, ip_address)
             VALUES ($1, $2, $3, $4, $5::jsonb, $6)`,
            [
              req.user?.userId ?? null,
              `${req.method} ${req.path}`,
              extractResourceType(req.path),
              extractResourceId(req.params),
              JSON.stringify({
                method: req.method,
                path: req.path,
                params: req.params,
                query: req.query,
                statusCode: res.statusCode,
              }),
              // Prefer x-forwarded-for when behind a proxy (Render/Railway/etc.)
              (req.headers['x-forwarded-for'] as string)?.split(',')[0]?.trim()
                || req.ip
                || req.socket.remoteAddress
                || null,
            ]
          );
        } catch (error) {
          // Do not crash the request path because audit logging failed
          console.error('Audit log error:', error);
        }
      })();
    });
  });

  next();
};

const isSensitiveAction = (method: string, path: string): boolean => {
  const sensitiveMethods = ['POST', 'PUT', 'DELETE', 'PATCH'];
  return sensitiveMethods.includes(method) && path.startsWith('/api/');
};

const extractResourceType = (path: string): string | null => {
  const parts = path.split('/').filter(Boolean);
  // Example: /api/v1/users/123 -> resource "users"
  return parts.length >= 2 ? parts[parts.length - 2] : null;
};

const extractResourceId = (params: any): string | null => {
  return (
    params?.id ||
    params?.userId ||
    params?.batchId ||
    params?.transactionId ||
    null
  );
};
