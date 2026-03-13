import * as React from 'react';
import { Routes, Route, Navigate } from 'react-router-dom';
import AdminLayout from '../../components/admin/AdminLayout';
import Dashboard from './Dashboard';
import UserManagement from './UserManagement';
import TransactionManagement from './TransactionManagement';
import BatchManagement from './BatchManagement';
import InventoryManagement from './InventoryManagement';
import PricingManagement from './PricingManagement';
import ProductManagement from './ProductManagement';
import AnalyticsDashboard from './AnalyticsDashboard';
import AuditLogs from './AuditLogs';
import SystemIntegrity from './SystemIntegrity';
import MessagesPage from '../shared/MessagesPage';
import NotificationsPage from '../shared/NotificationsPage';
import FleetTrackingPage from '../shared/FleetTrackingPage';

const AdminDashboard: React.FC = () => {
  return (
    <Routes>
      <Route path="/" element={<AdminLayout />}>
        <Route index element={<Dashboard />} />
        <Route path="users" element={<UserManagement />} />
        <Route path="transactions" element={<TransactionManagement />} />
        <Route path="batches" element={<BatchManagement />} />
        <Route path="inventory" element={<InventoryManagement />} />
        <Route path="products" element={<ProductManagement />} />
        <Route path="pricing" element={<PricingManagement />} />
        <Route path="analytics" element={<AnalyticsDashboard />} />
        <Route path="audit-logs" element={<AuditLogs />} />
        <Route path="integrity" element={<SystemIntegrity />} />
        <Route path="fleet" element={<FleetTrackingPage />} />
        <Route path="messages" element={<MessagesPage />} />
        <Route path="notifications" element={<NotificationsPage />} />
        <Route path="*" element={<Navigate to="/admin" replace />} />
      </Route>
    </Routes>
  );
};

export default AdminDashboard;
