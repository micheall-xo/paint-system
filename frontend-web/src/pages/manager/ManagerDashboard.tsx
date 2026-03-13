import React from 'react';
import { Routes, Route, Navigate } from 'react-router-dom';
import ManagerLayout from '../../components/manager/ManagerLayout';
import { useAuthStore } from '../../store/authStore';
import Dashboard from './Dashboard';
import TaskManagement from './TaskManagement';
import ProductionStatus from './ProductionStatus';
import BatchApproval from './BatchApproval';
import QualityControl from './QualityControl';
import InventoryTracking from './InventoryTracking';
import Reports from './Reports';
import AttendanceAlerts from './AttendanceAlerts';

const ManagerDashboard: React.FC = () => {
  const user = useAuthStore((state) => state.user);
  const isQcTechnician = user?.role === 'qc_technician';

  return (
    <Routes>
      <Route element={<ManagerLayout />}>
        <Route index element={isQcTechnician ? <Navigate to="/manager/quality" replace /> : <Dashboard />} />
        {!isQcTechnician && <Route path="tasks" element={<TaskManagement />} />}
        {!isQcTechnician && <Route path="production" element={<ProductionStatus />} />}
        {!isQcTechnician && <Route path="batches" element={<BatchApproval />} />}
        <Route path="quality" element={<QualityControl />} />
        {!isQcTechnician && <Route path="inventory" element={<InventoryTracking />} />}
        {!isQcTechnician && <Route path="reports" element={<Reports />} />}
        {!isQcTechnician && <Route path="attendance-alerts" element={<AttendanceAlerts />} />}
        <Route path="*" element={<Navigate to={isQcTechnician ? '/manager/quality' : '/manager'} replace />} />
      </Route>
    </Routes>
  );
};

export default ManagerDashboard;
