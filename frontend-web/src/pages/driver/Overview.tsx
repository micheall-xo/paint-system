import * as React from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Alert,
  Box,
  Button,
  Chip,
  CircularProgress,
  Paper,
  Stack,
  Typography,
} from '@mui/material';
import {
  AccessTime as AccessTimeIcon,
  LocalShipping as LocalShippingIcon,
  Place as PlaceIcon,
} from '@mui/icons-material';
import api from '../../services/api';
import { fetchFleetTrips, fetchFleetTrucks, FleetTrip, FleetTruck } from '../../services/logistics';

const Overview: React.FC = () => {
  const navigate = useNavigate();
  const [trips, setTrips] = React.useState<FleetTrip[]>([]);
  const [trucks, setTrucks] = React.useState<FleetTruck[]>([]);
  const [workedMinutesToday, setWorkedMinutesToday] = React.useState(0);
  const [isLoading, setIsLoading] = React.useState(true);
  const [errorMessage, setErrorMessage] = React.useState('');

  React.useEffect(() => {
    let cancelled = false;

    const loadData = async () => {
      setIsLoading(true);
      setErrorMessage('');
      try {
        const [nextTrips, nextTrucks, attendanceResponse] = await Promise.all([
          fetchFleetTrips(),
          fetchFleetTrucks(),
          api.get('/operations/attendance/me'),
        ]);

        if (cancelled) {
          return;
        }

        setTrips(nextTrips);
        setTrucks(nextTrucks);
        setWorkedMinutesToday(Number(attendanceResponse.data?.workedMinutesToday || 0));
      } catch (error) {
        console.error('Failed to load driver overview', error);
        if (!cancelled) {
          setErrorMessage('Failed to load driver overview.');
        }
      } finally {
        if (!cancelled) {
          setIsLoading(false);
        }
      }
    };

    void loadData();

    return () => {
      cancelled = true;
    };
  }, []);

  const activeTrip = React.useMemo(
    () => trips.find((trip) => !['completed', 'cancelled'].includes(trip.status)) || trips[0] || null,
    [trips]
  );

  const assignedTruck = React.useMemo(() => {
    if (!activeTrip) {
      return trucks[0] || null;
    }
    return trucks.find((truck) => truck.id === activeTrip.truckId) || trucks[0] || null;
  }, [activeTrip, trucks]);

  return (
    <Box>
      <Stack
        direction={{ xs: 'column', md: 'row' }}
        justifyContent="space-between"
        alignItems={{ xs: 'flex-start', md: 'center' }}
        spacing={2}
        sx={{ mb: 3 }}
      >
        <Box>
          <Typography variant="h4" gutterBottom>
            Driver Command
          </Typography>
          <Typography variant="body2" color="text.secondary">
            Track your assigned truck, keep dispatch informed, and manage delivery progress without leaving the app.
          </Typography>
        </Box>
        <Button
          variant="contained"
          startIcon={<LocalShippingIcon />}
          onClick={() => navigate(activeTrip ? `/driver/tracking?trip=${activeTrip.id}` : '/driver/tracking')}
        >
          Open live tracking
        </Button>
      </Stack>

      {errorMessage && (
        <Alert severity="error" sx={{ mb: 2 }}>
          {errorMessage}
        </Alert>
      )}

      {isLoading ? (
        <Box sx={{ minHeight: 280, display: 'grid', placeItems: 'center' }}>
          <CircularProgress />
        </Box>
      ) : (
        <>
          <Stack direction={{ xs: 'column', lg: 'row' }} spacing={2} sx={{ mb: 3 }}>
            <Paper sx={{ flex: 1, p: 2.5 }}>
              <Stack direction="row" spacing={1.25} alignItems="center" sx={{ mb: 1 }}>
                <LocalShippingIcon color="primary" />
                <Typography variant="subtitle1">Current trip</Typography>
              </Stack>
              <Typography variant="h5" sx={{ mb: 0.5 }}>
                {activeTrip?.tripCode || 'No active trip'}
              </Typography>
              <Typography variant="body2" color="text.secondary">
                {activeTrip ? `${activeTrip.destination} · ${activeTrip.status.replace('_', ' ')}` : 'Dispatch will assign your next route here.'}
              </Typography>
            </Paper>

            <Paper sx={{ flex: 1, p: 2.5 }}>
              <Stack direction="row" spacing={1.25} alignItems="center" sx={{ mb: 1 }}>
                <PlaceIcon color="primary" />
                <Typography variant="subtitle1">Assigned truck</Typography>
              </Stack>
              <Typography variant="h5" sx={{ mb: 0.5 }}>
                {assignedTruck?.truckCode || 'Waiting for assignment'}
              </Typography>
              <Typography variant="body2" color="text.secondary">
                {assignedTruck?.gpsDeviceId ? `Tracker: ${assignedTruck.gpsDeviceId}` : 'Your truck tracker will appear here once assigned.'}
              </Typography>
            </Paper>

            <Paper sx={{ flex: 1, p: 2.5 }}>
              <Stack direction="row" spacing={1.25} alignItems="center" sx={{ mb: 1 }}>
                <AccessTimeIcon color="primary" />
                <Typography variant="subtitle1">Worked today</Typography>
              </Stack>
              <Typography variant="h5" sx={{ mb: 0.5 }}>
                {(workedMinutesToday / 60).toFixed(1)} hrs
              </Typography>
              <Typography variant="body2" color="text.secondary">
                Attendance is synced with the same app account you use for live tracking.
              </Typography>
            </Paper>
          </Stack>

          <Paper sx={{ p: 2.5 }}>
            <Typography variant="h6" gutterBottom>
              Ready for dispatch
            </Typography>
            <Stack direction="row" spacing={1} flexWrap="wrap" useFlexGap sx={{ mb: 1.5 }}>
              <Chip label={`${trips.length} assigned trips`} />
              <Chip label={`${trucks.length} visible truck records`} />
              <Chip color={activeTrip ? 'primary' : 'default'} label={activeTrip ? 'Tracker route available' : 'Awaiting next trip'} />
            </Stack>
            <Typography variant="body2" color="text.secondary">
              Keep the tracking screen open once you leave the facility so dispatch can see the truck move in real time and receive departure alerts automatically.
            </Typography>
          </Paper>
        </>
      )}
    </Box>
  );
};

export default Overview;
