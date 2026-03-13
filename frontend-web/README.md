# Frontend Web Dashboard

React-based web dashboard for the Paint Manufacturing Management System.

## Features

- Role-based dashboards (Admin, Manager, Worker, Customer)
- Material-UI components
- JWT authentication
- Responsive design

## Setup

```bash
cd frontend-web
npm install
```

## Development

```bash
npm run dev
```

Runs on http://localhost:3001

## Build

```bash
npm run build
```

## Environment Variables

Create `.env` file:

```
VITE_API_URL=http://localhost:3000/api/v1
```

## Project Structure

```
src/
├── pages/          # Page components
│   ├── admin/
│   ├── manager/
│   ├── worker/
│   └── customer/
├── store/          # State management (Zustand)
├── components/     # Reusable components
└── services/       # API services
```
