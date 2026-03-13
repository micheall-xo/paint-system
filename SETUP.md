# Setup Guide

Complete setup instructions for the Paint Manufacturing Management System.

## Prerequisites

- **Node.js** 18+ and npm
- **PostgreSQL** 14+
- **Redis** 6+
- **Python** 3.9+ (for ML models, optional)
- **Git**

## Installation Steps

### 1. Clone and Install Dependencies

```bash
# Install root dependencies
npm install

# Install all workspace dependencies
npm run install:all
```

### 2. Database Setup

#### Install PostgreSQL (if not installed)

Download and install PostgreSQL from https://www.postgresql.org/download/windows/

During installation, remember the password you set for the `postgres` user.

#### Add PostgreSQL to PATH (Windows)

If `psql` command is not recognized, add PostgreSQL to your PATH:

1. Find your PostgreSQL installation (usually `C:\Program Files\PostgreSQL\<version>\bin`)
2. Add it to System PATH:
   - Open System Properties → Environment Variables
   - Edit "Path" variable
   - Add: `C:\Program Files\PostgreSQL\<version>\bin`
   - Restart your terminal

Or use the full path in commands below.

#### Create Database

**Option 1: Using psql command line**

```powershell
# Connect to PostgreSQL (use full path if not in PATH)
psql -U postgres

# Or with full path:
# "C:\Program Files\PostgreSQL\<version>\bin\psql.exe" -U postgres

# In psql prompt, create database:
CREATE DATABASE paint_system;

# Exit psql
\q
```

**Option 2: Using pgAdmin (GUI)**

1. Open pgAdmin
2. Connect to PostgreSQL server
3. Right-click "Databases" → Create → Database
4. Name: `paint_system`
5. Click Save

#### Run Migrations

```powershell
# Run initial schema (use full path if psql not in PATH)
psql -U postgres -d paint_system -f database/migrations/001_initial_schema.sql

# Or with full path:
# "C:\Program Files\PostgreSQL\<version>\bin\psql.exe" -U postgres -d paint_system -f database/migrations/001_initial_schema.sql

# Seed initial data (optional)
psql -U postgres -d paint_system -f database/seeds/001_initial_data.sql
```

**Alternative: Using pgAdmin Query Tool**

1. Open pgAdmin
2. Connect to `paint_system` database
3. Right-click database → Query Tool
4. Open and run `database/migrations/001_initial_schema.sql`
5. Then run `database/seeds/001_initial_data.sql` (optional)

### 3. Redis Setup

```bash
# Start Redis server
redis-server

# Or using Docker
docker run -d -p 6379:6379 redis:6-alpine
```

### 4. Environment Configuration

#### Backend

```bash
cd backend
cp .env.example .env
```

Edit `backend/.env`:
```env
DATABASE_URL=postgresql://postgres:password@localhost:5432/paint_system
REDIS_HOST=localhost
REDIS_PORT=6379
JWT_SECRET=your-super-secret-jwt-key
JWT_REFRESH_SECRET=your-super-secret-refresh-key
STRIPE_SECRET_KEY=sk_test_your_key
```

#### Frontend Web

```bash
cd frontend-web
cp .env.example .env
```

Edit `frontend-web/.env`:
```env
VITE_API_URL=http://localhost:3000/api/v1
```

#### Mobile App

```bash
cd mobile-app
cp .env.example .env
```

Edit `mobile-app/.env`:
```env
EXPO_PUBLIC_API_URL=http://localhost:3000/api/v1
```

### 5. Start Development Servers

#### Terminal 1: Backend
```bash
cd backend
npm run dev
```
Backend runs on http://localhost:3000

#### Terminal 2: Frontend Web
```bash
cd frontend-web
npm run dev
```
Frontend runs on http://localhost:3001

#### Terminal 3: Mobile App
```bash
cd mobile-app
npm start
```
Expo DevTools will open. Scan QR code with Expo Go app.

## Default Credentials

After seeding the database, you can login with:

- **Admin**: `admin@paint-system.com` / `Password123!`
- **Manager**: `manager@paint-system.com` / `Password123!`
- **Worker**: `worker@paint-system.com` / `Password123!`
- **Customer**: `customer@paint-system.com` / `Password123!`

**⚠️ Change these passwords in production!**

## Production Deployment

### Backend

```bash
cd backend
npm run build
NODE_ENV=production npm start
```

### Frontend

```bash
cd frontend-web
npm run build
# Deploy dist/ folder to your hosting service
```

### Mobile App

```bash
cd mobile-app
# Build for Android
eas build --platform android

# Build for iOS
eas build --platform ios
```

## Docker Deployment (Optional)

```bash
# Build and run with Docker Compose
docker-compose up -d
```

## Troubleshooting

### Database Connection Issues

- Verify PostgreSQL is running: `pg_isready`
- Check connection string in `.env`
- Ensure database exists: `psql -U postgres -l`

### Redis Connection Issues

- Verify Redis is running: `redis-cli ping`
- Check Redis host/port in `.env`

### Port Conflicts

- Backend default: 3000
- Frontend default: 3001
- Change in respective `.env` files if needed

## Next Steps

1. Configure Stripe API keys for payment processing
2. Set up ML model training pipeline
3. Configure NFC tag registration
4. Set up production database backups
5. Configure SSL/TLS certificates
6. Set up monitoring and logging

## Support

For issues or questions, refer to:
- Backend: `backend/README.md`
- Frontend: `frontend-web/README.md`
- Mobile: `mobile-app/README.md`
