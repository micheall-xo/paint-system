import React, { useEffect, useState } from 'react';
import {
  Grid,
  Paper,
  Typography,
  Box,
  CircularProgress,
  Card,
  CardContent,
  Button,
} from '@mui/material';
import {
  Assignment as TaskIcon,
  Factory as ProductionIcon,
  CheckCircle as CompletedIcon,
} from '@mui/icons-material';
import { useNavigate } from 'react-router-dom';
import api from '../../services/api';

interface DashboardStats {
  pendingTasks: number;
  inProgressTasks: number;
  completedTasks: number;
  activeBatches: number;
}

const Dashboard: React.FC = () => {
  const navigate = useNavigate();
  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetchDashboardStats();
  }, []);

  const fetchDashboardStats = async () => {
    try {
      const response = await api.get('/worker/summary');
      setStats(response.data);
    } catch (error) {
      console.error('Failed to fetch dashboard stats:', error);
      setError('Unable to load dashboard data.');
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
    onClick,
  }: {
    title: string;
    value: number;
    icon: React.ReactNode;
    color: string;
    onClick?: () => void;
  }) => (
    <Card
      sx={{
        borderLeft: `4px solid ${color}`,
        cursor: onClick ? 'pointer' : 'default',
        '&:hover': onClick ? { boxShadow: 4 } : {},
      }}
      onClick={onClick}
    >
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
        Worker Dashboard
      </Typography>
      <Typography variant="body2" color="text.secondary" sx={{ mb: 3 }}>
        Overview of your tasks and production activities
      </Typography>
      {error && (
        <Paper sx={{ p: 2, mb: 2 }}>
          <Typography color="error">{error}</Typography>
        </Paper>
      )}

      <Grid container spacing={3}>
        <Grid item xs={12} sm={6} md={3}>
          <StatCard
            title="Pending Tasks"
            value={stats?.pendingTasks || 0}
            icon={<TaskIcon />}
            color="#1976d2"
            onClick={() => navigate('/worker/tasks')}
          />
        </Grid>
        <Grid item xs={12} sm={6} md={3}>
          <StatCard
            title="In Progress"
            value={stats?.inProgressTasks || 0}
            icon={<ProductionIcon />}
            color="#ed6c02"
            onClick={() => navigate('/worker/tasks')}
          />
        </Grid>
        <Grid item xs={12} sm={6} md={3}>
          <StatCard
            title="Completed"
            value={stats?.completedTasks || 0}
            icon={<CompletedIcon />}
            color="#2e7d32"
            onClick={() => navigate('/worker/history')}
          />
        </Grid>
        <Grid item xs={12} sm={6} md={3}>
          <StatCard
            title="Active Batches"
            value={stats?.activeBatches || 0}
            icon={<ProductionIcon />}
            color="#9c27b0"
            onClick={() => navigate('/worker/production')}
          />
        </Grid>
      </Grid>

      <Paper sx={{ p: 3, mt: 3 }}>
        <Typography variant="h6" gutterBottom>
          Quick Actions
        </Typography>
        <Box sx={{ display: 'flex', gap: 2, flexWrap: 'wrap' }}>
          <Button
            variant="contained"
            onClick={() => navigate('/worker/tasks')}
          >
            View My Tasks
          </Button>
          <Button
            variant="outlined"
            onClick={() => navigate('/worker/production')}
          >
            Create New Batch
          </Button>
          <Button
            variant="outlined"
            onClick={() => navigate('/worker/scanner')}
          >
            Scan NFC Tag
          </Button>
          <Button
            variant="outlined"
            onClick={() => navigate('/worker/access')}
          >
            Clock In / Out
          </Button>
          <Button
            variant="outlined"
            onClick={() => navigate('/worker/defects')}
          >
            Report Defect
          </Button>
        </Box>
      </Paper>
    </Box>
  );
};

export default Dashboard;
