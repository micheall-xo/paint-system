import { Pool } from 'pg';
import { logger } from '../utils/logger';

const connectionString = process.env.DATABASE_URL;

if (!connectionString) {
  logger.error('DATABASE_URL is not set');
  process.exit(1);
}

// Force SSL for Neon/hosted DBs
export const pool = new Pool({
  connectionString,
  ssl: { rejectUnauthorized: false },
});

export const connectDB = async (): Promise<void> => {
  try {
    await pool.query('SELECT 1');
    logger.info('Connected to PostgreSQL');
  } catch (error) {
    logger.error('PostgreSQL connection error:', error);
    process.exit(1);
  }
};

export default pool;
