import React, { useEffect, useMemo, useState } from 'react';
import {
  Alert,
  Box,
  Button,
  Chip,
  CircularProgress,
  Grid,
  MenuItem,
  Paper,
  Stack,
  Table,
  TableBody,
  TableCell,
  TableContainer,
  TableHead,
  TableRow,
  TextField,
  Typography,
} from '@mui/material';
import {
  Login as ClockInIcon,
  Logout as ClockOutIcon,
  Refresh as RefreshIcon,
  Room as ZoneIcon,
} from '@mui/icons-material';
import api from '../../services/api';

type AttendanceLog = {
  id: string;
  rfid_tag_uid: string | null;
  clock_in: string | null;
  clock_out: string | null;
  gate_location: string;
  late_flag: boolean;
  worked_minutes: number | null;
};

type AttendancePayload = {
  workedMinutesToday: number;
  logs: AttendanceLog[];
};

const gateOptions = [
  'Main Gate',
  'North Gate',
  'South Gate',
  'Warehouse Gate',
];

const zoneOptions: Array<{ value: 'mixing_room' | 'warehouse' | 'loading_dock'; label: string }> = [
  { value: 'mixing_room', label: 'Mixing Room' },
  { value: 'warehouse', label: 'Warehouse' },
  { value: 'loading_dock', label: 'Loading Dock' },
];

const toHoursAndMinutes = (minutes: number) => {
  const safe = Number.isFinite(minutes) ? Math.max(0, Math.floor(minutes)) : 0;
  const hours = Math.floor(safe / 60);
  const mins = safe % 60;
  return `${hours}h ${mins}m`;
};

const AccessControl: React.FC = () => {
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [attendance, setAttendance] = useState<AttendancePayload>({ workedMinutesToday: 0, logs: [] });
  const [rfidTagUid, setRfidTagUid] = useState('');
  const [gateLocation, setGateLocation] = useState(gateOptions[0]);
  const [zoneName, setZoneName] = useState<'mixing_room' | 'warehouse' | 'loading_dock'>('mixing_room');
  const [message, setMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const openSession = useMemo(
    () => attendance.logs.find((log) => !!log.clock_in && !log.clock_out) || null,
    [attendance.logs]
  );

  const fetchAttendance = async () => {
    try {
      setLoading(true);
      const response = await api.get('/operations/attendance/me');
      setAttendance(response.data || { workedMinutesToday: 0, logs: [] });
    } catch (error: any) {
      setMessage({
        type: 'error',
        text: error?.response?.data?.error || 'Failed to load attendance records.',
      });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchAttendance();
  }, []);

  const handleClockIn = async () => {
    setSubmitting(true);
    setMessage(null);
    try {
      await api.post('/operations/attendance/clock-in', {
        rfidTagUid: rfidTagUid.trim() || undefined,
        gateLocation,
      });
      setMessage({ type: 'success', text: 'Clock-in recorded successfully.' });
      await fetchAttendance();
    } catch (error: any) {
      setMessage({ type: 'error', text: error?.response?.data?.error || 'Clock-in failed.' });
    } finally {
      setSubmitting(false);
    }
  };

  const handleClockOut = async () => {
    setSubmitting(true);
    setMessage(null);
    try {
      await api.post('/operations/attendance/clock-out');
      setMessage({ type: 'success', text: 'Clock-out recorded successfully.' });
      await fetchAttendance();
    } catch (error: any) {
      setMessage({ type: 'error', text: error?.response?.data?.error || 'Clock-out failed.' });
    } finally {
      setSubmitting(false);
    }
  };

  const handleZoneEntry = async () => {
    setSubmitting(true);
    setMessage(null);
    try {
      await api.post('/operations/attendance/zone-entry', { zoneName });
      const zoneLabel = zoneOptions.find((z) => z.value === zoneName)?.label || zoneName;
      setMessage({ type: 'success', text: `${zoneLabel} checkpoint recorded.` });
    } catch (error: any) {
      setMessage({ type: 'error', text: error?.response?.data?.error || 'Zone checkpoint failed.' });
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <Box display="flex" justifyContent="center" alignItems="center" minHeight="320px">
        <CircularProgress />
      </Box>
    );
  }

  return (
    <Box>
      <Typography variant="h4" gutterBottom>
        Workforce Access Control
      </Typography>
      <Typography variant="body2" color="text.secondary" sx={{ mb: 3 }}>
        Tap RFID/NFC on entry and exit, track gate location, and log zone checkpoints.
      </Typography>

      {message && (
        <Alert severity={message.type} sx={{ mb: 2 }}>
          {message.text}
        </Alert>
      )}

      <Grid container spacing={2} sx={{ mb: 2 }}>
        <Grid item xs={12} md={4}>
          <Paper sx={{ p: 2 }}>
            <Typography variant="body2" color="text.secondary">
              Worked Today
            </Typography>
            <Typography variant="h5" sx={{ fontWeight: 700 }}>
              {toHoursAndMinutes(attendance.workedMinutesToday || 0)}
            </Typography>
          </Paper>
        </Grid>
        <Grid item xs={12} md={4}>
          <Paper sx={{ p: 2 }}>
            <Typography variant="body2" color="text.secondary">
              Session Status
            </Typography>
            <Chip
              color={openSession ? 'success' : 'default'}
              label={openSession ? 'Clocked In' : 'Clocked Out'}
              size="small"
              sx={{ mt: 1 }}
            />
          </Paper>
        </Grid>
        <Grid item xs={12} md={4}>
          <Paper sx={{ p: 2 }}>
            <Typography variant="body2" color="text.secondary">
              Last Gate
            </Typography>
            <Typography variant="h6">{attendance.logs[0]?.gate_location || '-'}</Typography>
          </Paper>
        </Grid>
      </Grid>

      <Paper sx={{ p: 3, mb: 3 }}>
        <Stack spacing={2}>
          <TextField
            label="RFID/NFC Tag UID"
            value={rfidTagUid}
            onChange={(e) => setRfidTagUid(e.target.value)}
            placeholder="Tap card or enter UID"
            fullWidth
          />
          <TextField
            select
            label="Gate Location"
            value={gateLocation}
            onChange={(e) => setGateLocation(e.target.value)}
            fullWidth
          >
            {gateOptions.map((gate) => (
              <MenuItem key={gate} value={gate}>
                {gate}
              </MenuItem>
            ))}
          </TextField>
          <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1}>
            <Button
              variant="contained"
              startIcon={<ClockInIcon />}
              disabled={submitting || !!openSession}
              onClick={handleClockIn}
            >
              Clock In
            </Button>
            <Button
              variant="outlined"
              startIcon={<ClockOutIcon />}
              disabled={submitting || !openSession}
              onClick={handleClockOut}
            >
              Clock Out
            </Button>
            <Button
              variant="text"
              startIcon={<RefreshIcon />}
              disabled={submitting}
              onClick={fetchAttendance}
            >
              Refresh
            </Button>
          </Stack>
        </Stack>
      </Paper>

      <Paper sx={{ p: 3, mb: 3 }}>
        <Typography variant="h6" gutterBottom>
          Zone Checkpoints
        </Typography>
        <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1}>
          <TextField
            select
            label="Zone"
            value={zoneName}
            onChange={(e) => setZoneName(e.target.value as 'mixing_room' | 'warehouse' | 'loading_dock')}
            sx={{ minWidth: 220 }}
          >
            {zoneOptions.map((zone) => (
              <MenuItem key={zone.value} value={zone.value}>
                {zone.label}
              </MenuItem>
            ))}
          </TextField>
          <Button
            variant="contained"
            color="secondary"
            startIcon={<ZoneIcon />}
            disabled={submitting}
            onClick={handleZoneEntry}
          >
            Log Zone Entry
          </Button>
        </Stack>
      </Paper>

      <Paper sx={{ p: 3 }}>
        <Typography variant="h6" gutterBottom>
          Recent Attendance Logs
        </Typography>
        <TableContainer>
          <Table size="small">
            <TableHead>
              <TableRow>
                <TableCell>Clock In</TableCell>
                <TableCell>Clock Out</TableCell>
                <TableCell>Gate</TableCell>
                <TableCell>RFID UID</TableCell>
                <TableCell>Worked</TableCell>
                <TableCell>Late</TableCell>
              </TableRow>
            </TableHead>
            <TableBody>
              {attendance.logs.map((log) => (
                <TableRow key={log.id}>
                  <TableCell>{log.clock_in ? new Date(log.clock_in).toLocaleString() : '-'}</TableCell>
                  <TableCell>{log.clock_out ? new Date(log.clock_out).toLocaleString() : '-'}</TableCell>
                  <TableCell>{log.gate_location}</TableCell>
                  <TableCell>{log.rfid_tag_uid || '-'}</TableCell>
                  <TableCell>{log.worked_minutes !== null ? toHoursAndMinutes(log.worked_minutes) : '-'}</TableCell>
                  <TableCell>
                    <Chip size="small" label={log.late_flag ? 'Late' : 'On Time'} color={log.late_flag ? 'warning' : 'success'} />
                  </TableCell>
                </TableRow>
              ))}
              {attendance.logs.length === 0 && (
                <TableRow>
                  <TableCell colSpan={6}>
                    <Typography variant="body2" color="text.secondary" align="center">
                      No attendance records yet.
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

export default AccessControl;
