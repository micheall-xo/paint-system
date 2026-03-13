import rateLimit from 'express-rate-limit';
import { Request, Response } from 'express';

const isLocalDevelopment = process.env.NODE_ENV !== 'production';

const isLocalIp = (value?: string | null) => {
  if (!value) {
    return false;
  }

  const normalized = value.replace('::ffff:', '').split(',')[0].trim();
  return normalized === '127.0.0.1' || normalized === '::1' || normalized === 'localhost';
};

const isLocalRequest = (req: Request) => {
  const forwardedFor = req.headers['x-forwarded-for'];
  const forwardedValue = Array.isArray(forwardedFor) ? forwardedFor[0] : forwardedFor;

  return (
    isLocalIp(req.ip) ||
    isLocalIp(req.socket.remoteAddress) ||
    isLocalIp(forwardedValue)
  );
};

const buildRateLimitHandler =
  (message: string) =>
  (req: Request, res: Response) => {
    const resetTime = (req as any).rateLimit?.resetTime;
    const retryAfterSeconds = resetTime
      ? Math.max(1, Math.ceil((new Date(resetTime).getTime() - Date.now()) / 1000))
      : undefined;

    if (retryAfterSeconds) {
      res.setHeader('Retry-After', retryAfterSeconds.toString());
    }

    res.status(429).json({
      error: message,
      retryAfterSeconds: retryAfterSeconds || null,
    });
  };

export const rateLimiter = rateLimit({
  windowMs: 1 * 60 * 1000, // 1 minute
  max: 100, // limit each IP to 100 requests per windowMs
  handler: buildRateLimitHandler('Too many requests from this IP, please try again later.'),
  standardHeaders: true,
  legacyHeaders: false,
});

export const authRateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 10, // limit each IP to 10 login requests per windowMs
  handler: buildRateLimitHandler('Too many authentication attempts, please wait a few minutes before trying again.'),
  skipSuccessfulRequests: true,
  skip: (req) => isLocalDevelopment && isLocalRequest(req),
  standardHeaders: true,
  legacyHeaders: false,
});
