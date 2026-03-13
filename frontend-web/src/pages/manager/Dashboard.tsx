import React, { useEffect, useState } from 'react';
import {
  Grid,
  Typography,
  Box,
  CircularProgress,
  Card,
  CardContent,
} from '@mui/material';
import {
  Assignment as TaskIcon,
  Factory as ProductionIcon,
  CheckCircle as ApproveIcon,
  Warning as WarningIcon,
  AccessAlarm as AttendanceIcon,
} from '@mui/icons-material';
import api from '../../services/api';

interface DashboardStats {
  pendingTasks: number;
  inProgressBatches: number;
  pendingApprovals: number;
  qualityIssues: number;
  attendanceAlerts: number;
}

const Dashboard: React.FC = () => {
  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetchDashboardStats();
  }, []);

  const fetchDashboardStats = async () => {
    try {
      const [summaryResult, attendanceResult] = await Promise.allSettled([
        api.get('/manager/summary'),
        api.get('/operations/attendance/alerts'),
      ]);

      const summaryData =
        summaryResult.status === 'fulfilled'
          ? summaryResult.value.data
          : {
              pendingTasks: 0,
              inProgressBatches: 0,
              pendingApprovals: 0,
              qualityIssues: 0,
            };

      const attendanceAlerts =
        attendanceResult.status === 'fulfilled'
          ? Number(attendanceResult.value?.data?.lateEntries?.length || 0) +
            Number(attendanceResult.value?.data?.missingClockIn?.length || 0)
          : 0;

      if (summaryResult.status === 'rejected') {
        console.error('Failed to fetch manager summary:', summaryResult.reason);
      }
      if (attendanceResult.status === 'rejected') {
        console.error('Failed to fetch attendance alerts:', attendanceResult.reason);
      }

      setStats({
        ...summaryData,
        attendanceAlerts,
      });
    } catch (error) {
      console.error('Failed to fetch dashboard stats:', error);
    } finally {
      setLoading(false);
    }
  };

  if (loading) {
    return (
      <Box display="flex" justifyContent="center" alignItems="center" minHeight="400px">
        <CircularProgress />
      </Box>
    );
  }

  const StatCard = ({
    title,
    value,
    icon,
    color,
  }: {
    title: string;
    value: number;
    icon: React.ReactNode;
    color: string;
  }) => (
    <Card sx={{ borderLeft: `4px solid ${color}` }}>
      <CardContent>
        <Box sx={{ display: 'flex', alignItems: 'center', mb: 2 }}>
          <Box sx={{ color, mr: 2 }}>{icon}</Box>
          <Typography variant="h6" component="div">
            {title}
          </Typography>
        </Box>
        <Typography variant="h4" component="div" sx={{ fontWeight: 'bold' }}>
          {value}
        </Typography>
      </CardContent>
    </Card>
  );

  return (
    <Box>
      <Typography variant="h4" gutterBottom>
        Manager Dashboard
      </Typography>
      <Typography variant="body2" color="text.secondary" sx={{ mb: 3 }}>
        Production overview and quick actions
      </Typography>

      <Grid container spacing={3}>
        <Grid item xs={12} sm={6} md={3}>
          <StatCard
            title="Pending Tasks"
            value={stats?.pendingTasks || 0}
            icon={<TaskIcon />}
            color="#1976d2"
          />
        </Grid>
        <Grid item xs={12} sm={6} md={3}>
          <StatCard
            title="In Progress Batches"
            value={stats?.inProgressBatches || 0}
            icon={<ProductionIcon />}
            color="#ed6c02"
          />
        </Grid>
        <Grid item xs={12} sm={6} md={3}>
          <StatCard
            title="Pending Approvals"
            value={stats?.pendingApprovals || 0}
            icon={<ApproveIcon />}
            color="#2e7d32"
          />
        </Grid>
        <Grid item xs={12} sm={6} md={3}>
          <StatCard
            title="Quality Issues"
            value={stats?.qualityIssues || 0}
            icon={<WarningIcon />}
            color="#d32f2f"
          />
        </Grid>
        <Grid item xs={12} sm={6} md={3}>
          <StatCard
            title="Attendance Alerts"
            value={stats?.attendanceAlerts || 0}
            icon={<AttendanceIcon />}
            color="#7b1fa2"
          />
        </Grid>
      </Grid>
    </Box>
  );
};

export default Dashboard;
