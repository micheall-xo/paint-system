# Backend API Documentation

## Overview

The backend API is built with Node.js, Express.js, and TypeScript. It provides a RESTful API for the paint manufacturing management system.

## Setup

### Prerequisites

- Node.js 18+
- PostgreSQL 14+
- Redis 6+

### Installation

```bash
cd backend
npm install
```

### Environment Variables

Copy `.env.example` to `.env` and configure:

```bash
cp .env.example .env
```

Key environment variables:
- `DATABASE_URL`: PostgreSQL connection string
- `REDIS_HOST`, `REDIS_PORT`: Redis configuration
- `JWT_SECRET`, `JWT_REFRESH_SECRET`: JWT signing secrets
- `STRIPE_SECRET_KEY`: Stripe API key for payments

### Database Setup

```bash
# Run migrations
psql -U postgres -d paint_system -f ../database/migrations/001_initial_schema.sql

# Seed initial data (optional)
psql -U postgres -d paint_system -f ../database/seeds/001_initial_data.sql
```

### Running

```bash
# Development
npm run dev

# Production
npm run build
npm start
```

## API Endpoints

### Authentication

- `POST /api/v1/auth/register` - Register new user
- `POST /api/v1/auth/login` - Login
- `POST /api/v1/auth/logout` - Logout
- `POST /api/v1/auth/refresh` - Refresh token
- `GET /api/v1/auth/me` - Get current user

### Admin Routes (`/api/v1/admin`)

Requires `admin` role.

- `GET /users` - List all users
- `POST /users` - Create user
- `PUT /users/:id` - Update user
- `PUT /users/:id/suspend` - Suspend/activate user
- `GET /transactions` - List all transactions
- `GET /batches` - List all batches
- `PUT /batches/:id/approve` - Approve batch
- `GET /audit-logs` - View audit logs
- `GET /analytics/dashboard` - Dashboard analytics

### Worker Routes (`/api/v1/worker`)

Requires `worker` role.

- `GET /tasks` - Get assigned tasks
- `PUT /tasks/:id/start` - Start task
- `PUT /tasks/:id/complete` - Complete task
- `POST /batches` - Create production batch
- `POST /batches/:id/materials` - Record material usage
- `POST /defects` - Report defect
- `GET /history` - Work history

### Manager Routes (`/api/v1/manager`)

Requires `manager` role.

- `GET /workers` - List workers
- `POST /tasks` - Assign task
- `GET /production/status` - Production status
- `GET /batches/pending-approval` - Batches pending approval
- `PUT /batches/:id/approve` - Approve batch
- `GET /inventory/movements` - Inventory movements
- `GET /reports/production` - Production reports

### Customer Routes (`/api/v1/customer`)

Requires `customer` role.

- `GET /products` - Browse products
- `GET /products/:id` - Product details
- `GET /orders` - List orders
- `POST /orders` - Create order

### Payment Routes (`/api/v1/payments`)

- `POST /create-intent` - Create payment intent
- `POST /confirm` - Confirm payment
- `GET /:transactionId` - Get transaction
- `POST /:transactionId/refund` - Refund (admin only)

### NFC Routes (`/api/v1/nfc`)

- `POST /register` - Register NFC tag (admin/manager)
- `POST /scan` - Scan NFC tag
- `GET /tag/:tagUid` - Get tag info

### ML Routes (`/api/v1/ml`)

- `POST /predict/quality` - Predict batch quality
- `POST /predict/anomaly` - Detect anomaly
- `POST /predict/demand` - Forecast demand
- `GET /models` - List ML models (admin)
- `GET /predictions/:batchId` - Get predictions for batch

### Ledger Routes (`/api/v1/ledger`)

Admin only.

- `GET /chain` - Get ledger chain
- `GET /verify` - Verify integrity
- `GET /integrity-check` - Full integrity check

## Authentication

All protected routes require a JWT token in the Authorization header:

```
Authorization: Bearer <access_token>
```

## Error Handling

Errors are returned in the following format:

```json
{
  "error": "Error message",
  "stack": "..." // Only in development
}
```

## Security Features

- JWT-based authentication
- bcrypt password hashing (12 rounds)
- Role-based access control (RBAC)
- Rate limiting
- Audit logging
- Immutable transaction ledger
- Input validation with Zod

## Database

The system uses PostgreSQL with the following key tables:

- `users` - User accounts
- `production_batches` - Production batches
- `nfc_tags` - NFC tag registry
- `inventory_movements` - Inventory tracking
- `payment_transactions` - Payment records
- `transaction_ledger` - Immutable ledger
- `ml_models` - ML model registry
- `ml_predictions` - ML predictions
- `audit_logs` - Audit trail

## Testing

```bash
npm test
```
