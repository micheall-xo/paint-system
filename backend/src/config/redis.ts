import { createClient } from 'redis';
import { logger } from '../utils/logger';

let redisClient: ReturnType<typeof createClient> | null = null;
let hasLoggedConnectionFailure = false;

export const getRedisClient = () => redisClient;

export const initRedis = async (): Promise<void> => {
  const url = process.env.REDIS_URL;

  // Disable Redis if not configured
  if (!url) {
    logger.warn('REDIS_URL not set; Redis disabled');
    return;
  }

  redisClient = createClient({ url });

  redisClient.on('error', (err) => {
    // Log once to avoid spam
    if (!hasLoggedConnectionFailure) {
      logger.error('Redis Client Error', err);
      hasLoggedConnectionFailure = true;
    }
  });

  try {
    await redisClient.connect();
    logger.info('Connected to Redis');
    hasLoggedConnectionFailure = false;
  } catch (err) {
    if (!hasLoggedConnectionFailure) {
      logger.error('Redis connection failed; continuing without Redis', err);
      hasLoggedConnectionFailure = true;
    }
    redisClient = null;
  }
};
