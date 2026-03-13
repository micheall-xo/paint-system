import React, { useEffect, useState } from 'react';
import {
  Alert,
  Box,
  Button,
  Card,
  CardContent,
  Chip,
  CircularProgress,
  Grid,
  Paper,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  Typography,
} from '@mui/material';
import { Refresh as RefreshIcon } from '@mui/icons-material';
import api from '../../services/api';

type LateEntry = {
  id: string;
  user_id: string;
  first_name: string;
  last_name: string;
  email: string;
  clock_in: string;
  gate_location: string;
  late_flag: boolean;
};

type MissingClockIn = {
  id: string;
  first_name: string;
  last_name: string;
  email: string;
  shift_start: string;
};

type AlertsResponse = {
  lateEntries: LateEntry[];
  missingClockIn: MissingClockIn[];
};

const AttendanceAlerts: React.FC = () => {
  const [loading, setLoading] = useState(true);
  const [alerts, setAlerts] = useState<AlertsResponse>({ lateEntries: [], missingClockIn: [] });
  const [error, setError] = useState<string | null>(null);

  const fetchAlerts = async () => {
    try {
      setError(null);
      const response = await api.get('/operations/attendance/alerts');
      setAlerts(response.data || { lateEntries: [], missingClockIn: [] });
    } catch (err: any) {
      setError(err?.response?.data?.error || 'Failed to load attendance alerts');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchAlerts();
    const interval = setInterval(fetchAlerts, 60000);
    return () => clearInterval(interval);
  }, []);

  if (loading) {
    return (
      <Box display="flex" justifyContent="center" alignItems="center" minHeight="320px">
        <CircularProgress />
      </Box>
    );
  }

  return (
    <Box>
      <Box sx={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', mb: 2 }}>
        <Typography variant="h4">Attendance Alerts</Typography>
        <Button variant="outlined" startIcon={<RefreshIcon />} onClick={fetchAlerts}>
          Refresh
        </Button>
      </Box>
      <Typography variant="body2" color="text.secondary" sx={{ mb: 3 }}>
        Monitor workers who clocked in late or missed clock-in for today.
      </Typography>

      {error && (
        <Alert severity="error" sx={{ mb: 2 }}>
          {error}
        </Alert>
      )}

      <Grid container spacing={2} sx={{ mb: 2 }}>
        <Grid item xs={12} md={6}>
          <Card sx={{ borderLeft: '4px solid #ed6c02' }}>
            <CardContent>
              <Typography variant="body2" color="text.secondary">
                Late Clock-Ins Today
              </Typography>
              <Typography variant="h4">{alerts.lateEntries.length}</Typography>
            </CardContent>
          </Card>
        </Grid>
        <Grid item xs={12} md={6}>
          <Card sx={{ borderLeft: '4px solid #d32f2f' }}>
            <CardContent>
              <Typography variant="body2" color="text.secondary">
                Missing Clock-In Alerts
              </Typography>
              <Typography variant="h4">{alerts.missingClockIn.length}</Typography>
            </CardContent>
          </Card>
        </Grid>
      </Grid>

      <Paper sx={{ p: 2, mb: 3 }}>
        <Typography variant="h6" gutterBottom>
          Workers Missing Clock-In
        </Typography>
        <TableContainer>
          <Table size="small">
            <TableHead>
              <TableRow>
                <TableCell>Name</TableCell>
                <TableCell>Email</TableCell>
                <TableCell>Shift Start</TableCell>
                <TableCell>Status</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {alerts.missingClockIn.map((worker) => (
                <TableRow key={worker.id}>
                  <TableCell>{worker.first_name} {worker.last_name}</TableCell>
                  <TableCell>{worker.email}</TableCell>
                  <TableCell>{worker.shift_start || '-'}</TableCell>
                  <TableCell>
                    <Chip color="error" size="small" label="Missing Clock-In" />
                  </TableCell>
                </TableRow>
              ))}
              {alerts.missingClockIn.length === 0 && (
                <TableRow>
                  <TableCell colSpan={4}>
                    <Typography align="center" variant="body2" color="text.secondary">
                      No missing clock-in alerts.
                    </Typography>
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
        </TableContainer>
      </Paper>

      <Paper sx={{ p: 2 }}>
        <Typography variant="h6" gutterBottom>
          Late Clock-Ins
        </Typography>
        <TableContainer>
          <Table size="small">
            <TableHead>
              <TableRow>
                <TableCell>Name</TableCell>
                <TableCell>Email</TableCell>
                <TableCell>Clock In Time</TableCell>
                <TableCell>Gate</TableCell>
                <TableCell>Status</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {alerts.lateEntries.map((entry) => (
                <TableRow key={entry.id}>
                  <TableCell>{entry.first_name} {entry.last_name}</TableCell>
                  <TableCell>{entry.email}</TableCell>
                  <TableCell>{new Date(entry.clock_in).toLocaleString()}</TableCell>
                  <TableCell>{entry.gate_location}</TableCell>
                  <TableCell>
                    <Chip color="warning" size="small" label="Late" />
                  </TableCell>
                </TableRow>
              ))}
              {alerts.lateEntries.length === 0 && (
                <TableRow>
                  <TableCell colSpan={5}>
                    <Typography align="center" variant="body2" color="text.secondary">
                      No late entries recorded today.
                    </Typography>
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
        </TableContainer>
      </Paper>
    </Box>
  );
};

export default AttendanceAlerts;
