import './config/env';
import express, { Express, Request, Response, NextFunction } from 'express';
import cors from 'cors';
import helmet from 'helmet';
import { createServer } from 'http';
import { AddressInfo } from 'net';
import { errorHandler } from './middleware/error.middleware';
import { logger } from './utils/logger';
import { rateLimiter } from './middleware/rateLimiter.middleware';
import { auditLog } from './middleware/audit.middleware';
import { connectDB } from './config/database';
import { ensureSchemaCompatibility } from './config/schemaCompatibility';
// import { initRedis } from './config/redis';

// Routes
import authRoutes from './routes/auth.routes';
import adminRoutes from './routes/admin.routes';
import workerRoutes from './routes/worker.routes';
import managerRoutes from './routes/manager.routes';
import customerRoutes from './routes/customer.routes';
import paymentRoutes from './routes/payment.routes';
import nfcRoutes from './routes/nfc.routes';
import mlRoutes from './routes/ml.routes';
import ledgerRoutes from './routes/ledger.routes';
import operationsRoutes from './routes/operations.routes';
import logisticsRoutes from './routes/logistics.routes';
import syncRoutes from './routes/sync.routes';
import trackingRoutes from './routes/tracking.routes';
import notificationRoutes from './routes/notification.routes';
import messagesRoutes from './routes/messages.routes';
import realtimeRoutes from './routes/realtime.routes';

const app: Express = express();
const server = createServer(app);
const PORT = process.env.PORT ? Number(process.env.PORT) : 3000;

// Security middleware
app.use(helmet());
app.use(cors({
  origin: process.env.CORS_ORIGIN?.split(',') || ['http://localhost:3001'],
  credentials: true
}));

// Body parsing middleware
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true, limit: '10mb' }));

// Request logging
app.use((req: Request, res: Response, next: NextFunction) => {
  logger.info(`${req.method} ${req.path}`, {
    ip: req.ip,
    userAgent: req.get('user-agent')
  });
  next();
});

// api.interceptors.request.use((config) => {
//   const token = authStore.getState().accessToken; // or localStorage
//   if (token) config.headers.Authorization = `Bearer ${token}`;
//   return config;
// });


// Rate limiting
app.use('/api/', rateLimiter);
app.use('/api/', auditLog);

// Health check
app.get('/health', (req: Request, res: Response) => {
  res.json({ status: 'ok', timestamp: new Date().toISOString() });
});

// API Routes
const apiVersion = process.env.API_VERSION || 'v1';
app.use(`/api/${apiVersion}/auth`, authRoutes);
app.use(`/api/${apiVersion}/admin`, adminRoutes);
app.use(`/api/${apiVersion}/worker`, workerRoutes);
app.use(`/api/${apiVersion}/manager`, managerRoutes);
app.use(`/api/${apiVersion}/customer`, customerRoutes);
app.use(`/api/${apiVersion}/payments`, paymentRoutes);
app.use(`/api/${apiVersion}/nfc`, nfcRoutes);
app.use(`/api/${apiVersion}/ml`, mlRoutes);
app.use(`/api/${apiVersion}/ledger`, ledgerRoutes);
app.use(`/api/${apiVersion}/operations`, operationsRoutes);
app.use(`/api/${apiVersion}/logistics`, logisticsRoutes);
app.use(`/api/${apiVersion}/sync`, syncRoutes);
app.use(`/api/${apiVersion}/tracking`, trackingRoutes);
app.use(`/api/${apiVersion}/notifications`, notificationRoutes);
app.use(`/api/${apiVersion}/messages`, messagesRoutes);
app.use(`/api/${apiVersion}/events`, realtimeRoutes);

// 404 handler
app.use((req: Request, res: Response) => {
  res.status(404).json({ error: 'Route not found' });
});

// Error handler (must be last)
app.use(errorHandler);

const startServer = async () => {
  // await initRedis();
  await connectDB();
  await ensureSchemaCompatibility();

  server.listen(PORT, () => {
    const address = server.address();
    const actualPort = typeof address === 'string' || address === null ? PORT : (address as AddressInfo).port;
    logger.info(`Server running on port ${actualPort}`, { environment: process.env.NODE_ENV });
  });
};

startServer().catch((error) => {
  logger.error('Failed to start server', error);
  process.exit(1);
});

export default app;
