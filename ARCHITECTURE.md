# System Architecture

## Overview

The Paint Manufacturing Management System is a full-stack application designed for secure, scalable management of paint production, inventory, and sales.

## Technology Stack

### Backend
- **Runtime**: Node.js 18+ with TypeScript
- **Framework**: Express.js
- **Database**: PostgreSQL 14+
- **Cache/Sessions**: Redis 6+
- **Authentication**: JWT + bcrypt
- **Payment**: Stripe API
- **ML Integration**: TensorFlow.js / Python

### Frontend Web
- **Framework**: React 18 with TypeScript
- **UI Library**: Material-UI (MUI)
- **State Management**: Zustand
- **Build Tool**: Vite
- **Routing**: React Router

### Mobile App
- **Framework**: React Native with Expo
- **NFC**: react-native-nfc-manager
- **Camera**: expo-camera
- **Location**: expo-location
- **Navigation**: React Navigation

## System Components

### 1. Authentication & Authorization

- **JWT-based authentication** with access and refresh tokens
- **Role-based access control (RBAC)**:
  - Admin: Full system access
  - Manager: Production oversight, task assignment
  - Worker: Task execution, NFC scanning
  - Customer: Product browsing, ordering
- **Password hashing** with bcrypt (12 salt rounds)
- **Session management** with Redis
- **Audit logging** for all sensitive actions

### 2. Admin Gateway

**Capabilities:**
- User management (CRUD operations)
- Transaction oversight and refunds
- Batch approval/rejection
- System analytics dashboard
- Audit log viewing
- Transaction ledger integrity verification
- Pricing management

**Key Endpoints:**
- `/api/v1/admin/users` - User management
- `/api/v1/admin/transactions` - Transaction management
- `/api/v1/admin/batches` - Batch management
- `/api/v1/admin/audit-logs` - Audit logs
- `/api/v1/admin/analytics/dashboard` - Analytics

### 3. Worker Gateway

**Capabilities:**
- View assigned tasks
- Create production batches
- Record material usage
- Scan NFC tags
- Report defects
- View work history

**Key Endpoints:**
- `/api/v1/worker/tasks` - Task management
- `/api/v1/worker/batches` - Batch creation
- `/api/v1/worker/nfc/scan` - NFC scanning
- `/api/v1/worker/defects` - Defect reporting

### 4. Manager Gateway

**Capabilities:**
- Assign tasks to workers
- Monitor production status
- Approve/reject batches
- Review quality control data
- Track inventory movements
- Generate reports

**Key Endpoints:**
- `/api/v1/manager/tasks` - Task assignment
- `/api/v1/manager/production/status` - Production monitoring
- `/api/v1/manager/batches/pending-approval` - Batch approval
- `/api/v1/manager/reports/production` - Reports

### 5. Customer Gateway

**Capabilities:**
- Browse products
- Create orders
- Make payments
- View order history
- Track orders

**Key Endpoints:**
- `/api/v1/customer/products` - Product catalog
- `/api/v1/customer/orders` - Order management
- `/api/v1/payments/create-intent` - Payment processing

### 6. NFC & Camera Integration

**Features:**
- NFC tag registration and scanning
- Automatic inventory updates
- Duplicate scan prevention
- Location tracking
- Visual verification with camera

**Flow:**
1. Worker scans NFC tag with mobile device
2. App reads tag UID and captures location
3. Backend validates tag and checks for duplicates
4. ML anomaly detection runs
5. Inventory movement recorded
6. Transaction added to immutable ledger

**Security:**
- Hardware-bound NFC UIDs (cannot be cloned)
- Time-based duplicate prevention
- Location verification
- ML anomaly detection

### 7. Machine Learning Integration

**Models:**

1. **Anomaly Detection**
   - Detects counterfeit tags, duplicate scans, inventory mismatches
   - Input: NFC scan data, location, device info, historical scans
   - Output: Anomaly probability, type, severity

2. **Quality Control**
   - Predicts batch quality before approval
   - Input: Formulation, material usage, production parameters
   - Output: Quality score, defect probability, recommendations

3. **Demand Forecasting**
   - Predicts inventory needs
   - Input: Historical sales, seasonal patterns
   - Output: Forecasted demand per product

**Integration:**
- Server-side: Full TensorFlow models
- Mobile: Lightweight TensorFlow Lite models
- API: `/api/v1/ml/predict/*` endpoints

### 8. Payment System

**Features:**
- Stripe integration
- Payment intent creation
- Automatic invoice generation
- Refund capability (admin)
- Transaction tracking

**Flow:**
1. Customer creates order
2. Backend creates Stripe payment intent
3. Frontend processes payment with Stripe Elements
4. Webhook confirms payment
5. Order status updated
6. Transaction added to ledger

### 9. Immutable Transaction Ledger

**Architecture:**
- Blockchain-like hash chaining
- SHA-256 cryptographic hashing
- Each block references previous block hash
- Immutable once confirmed
- Integrity verification

**Structure:**
```
Block N:
  - transaction_hash (SHA-256 of block data)
  - previous_hash (hash of Block N-1)
  - transaction_type
  - entity_type
  - entity_id
  - data_hash (hash of actual transaction data)
  - created_by
  - block_number
```

**Verification:**
- Hash chain validation
- Block hash verification
- Data hash verification
- Automated integrity checks

## Database Schema

### Key Tables

- `users` - User accounts with roles
- `production_batches` - Production batch records
- `nfc_tags` - NFC tag registry
- `inventory_movements` - Inventory tracking
- `payment_transactions` - Payment records
- `transaction_ledger` - Immutable ledger
- `ml_models` - ML model registry
- `ml_predictions` - ML prediction history
- `audit_logs` - Audit trail
- `tasks` - Task assignments
- `orders` - Customer orders
- `materials` - Raw materials inventory
- `paint_products` - Product catalog

## Security Architecture

### Authentication
- JWT tokens (15min access, 7day refresh)
- Token blacklisting on logout
- Secure password storage (bcrypt)

### Authorization
- Role-based access control (RBAC)
- Route-level permission checks
- Resource-level access validation

### Data Protection
- Input validation (Zod schemas)
- SQL injection prevention (parameterized queries)
- XSS prevention (input sanitization)
- HTTPS enforcement
- Rate limiting

### Audit & Compliance
- Comprehensive audit logging
- Immutable transaction ledger
- Integrity verification
- Audit log retention

## Scalability Considerations

### Database
- Strategic indexing
- Read replicas for reporting
- Connection pooling
- Partitioning for large tables

### Caching
- Redis for sessions
- Application-level caching
- CDN for static assets

### Horizontal Scaling
- Stateless API design
- Load balancing ready
- Microservices-ready architecture
- Queue system for background jobs

## Deployment

### Development
- Local PostgreSQL and Redis
- Development servers for each component
- Hot reload enabled

### Production
- Containerized deployment (Docker)
- Environment variable configuration
- SSL/TLS certificates
- Monitoring and logging
- Database backups
- CDN for frontend assets

## API Documentation

All API endpoints follow RESTful conventions:

- `GET` - Retrieve resources
- `POST` - Create resources
- `PUT` - Update resources
- `DELETE` - Delete resources

Authentication required for all endpoints except:
- `/api/v1/auth/register`
- `/api/v1/auth/login`
- `/health`

## Error Handling

Standardized error responses:

```json
{
  "error": "Error message",
  "stack": "..." // Development only
}
```

Status codes:
- `200` - Success
- `201` - Created
- `400` - Bad Request
- `401` - Unauthorized
- `403` - Forbidden
- `404` - Not Found
- `409` - Conflict
- `500` - Internal Server Error

## Monitoring & Logging

- Winston for application logging
- Audit logs in database
- Error tracking (Sentry recommended)
- Performance monitoring (APM tools)
- Health check endpoint

## Future Enhancements

- Real-time notifications (WebSockets)
- Advanced analytics dashboard
- Mobile app for managers/customers
- Enhanced ML model training pipeline
- Multi-tenant support
- Internationalization (i18n)
- Advanced reporting and exports
