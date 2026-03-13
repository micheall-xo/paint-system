import React from 'react';
import { Navigate, Route, Routes } from 'react-router-dom';
import DriverLayout from '../../components/driver/DriverLayout';
import Overview from './Overview';
import Tracking from './Tracking';
import TripHistory from './TripHistory';
import MessagesPage from '../shared/MessagesPage';
import NotificationsPage from '../shared/NotificationsPage';

const DriverDashboard: React.FC = () => {
  return (
    <Routes>
      <Route element={<DriverLayout />}>
        <Route index element={<Overview />} />
        <Route path="tracking" element={<Tracking />} />
        <Route path="history" element={<TripHistory />} />
        <Route path="messages" element={<MessagesPage />} />
        <Route path="notifications" element={<NotificationsPage />} />
        <Route path="*" element={<Navigate to="/driver" replace />} />
      </Route>
    </Routes>
  );
};

export default DriverDashboard;
