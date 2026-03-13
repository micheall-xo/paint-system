import React from 'react';
import { Routes, Route, Navigate } from 'react-router-dom';
import WorkerLayout from '../../components/worker/WorkerLayout';
import Dashboard from './Dashboard';
import Tasks from './Tasks';
import Production from './Production';
import Scanner from './Scanner';
import Defects from './Defects';
import History from './History';
import AccessControl from './AccessControl';
import MessagesPage from '../shared/MessagesPage';
import NotificationsPage from '../shared/NotificationsPage';

const WorkerDashboard: React.FC = () => {
  return (
    <Routes>
      <Route element={<WorkerLayout />}>
        <Route index element={<Dashboard />} />
        <Route path="tasks" element={<Tasks />} />
        <Route path="production" element={<Production />} />
        <Route path="access" element={<AccessControl />} />
        <Route path="scanner" element={<Scanner />} />
        <Route path="defects" element={<Defects />} />
        <Route path="history" element={<History />} />
        <Route path="messages" element={<MessagesPage />} />
        <Route path="notifications" element={<NotificationsPage />} />
        <Route path="*" element={<Navigate to="/worker" replace />} />
      </Route>
    </Routes>
  );
};

export default WorkerDashboard;
