import * as React from 'react';
import { formatDistanceToNow } from 'date-fns';
import {
  Alert,
  Box,
  Chip,
  CircularProgress,
  Paper,
  Stack,
  Typography,
} from '@mui/material';
import { fetchFleetTrips, FleetTrip } from '../../services/logistics';

const TripHistory: React.FC = () => {
  const [trips, setTrips] = React.useState<FleetTrip[]>([]);
  const [isLoading, setIsLoading] = React.useState(true);
  const [errorMessage, setErrorMessage] = React.useState('');

  React.useEffect(() => {
    let cancelled = false;

    const loadTrips = async () => {
      setIsLoading(true);
      setErrorMessage('');
      try {
        const nextTrips = await fetchFleetTrips();
        if (!cancelled) {
          setTrips(nextTrips);
        }
      } catch (error) {
        console.error('Failed to load trip history', error);
        if (!cancelled) {
          setErrorMessage('Failed to load trip history.');
        }
      } finally {
        if (!cancelled) {
          setIsLoading(false);
        }
      }
    };

    void loadTrips();

    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <Box>
      <Typography variant="h4" gutterBottom>
        Trip History
      </Typography>
      <Typography variant="body2" color="text.secondary" sx={{ mb: 3 }}>
        Review assigned deliveries, statuses, and the most recent location sync for every trip on your account.
      </Typography>

      {errorMessage && (
        <Alert severity="error" sx={{ mb: 2 }}>
          {errorMessage}
        </Alert>
      )}

      {isLoading ? (
        <Box sx={{ minHeight: 260, display: 'grid', placeItems: 'center' }}>
          <CircularProgress />
        </Box>
      ) : trips.length === 0 ? (
        <Paper sx={{ p: 3 }}>
          <Typography variant="h6" gutterBottom>
            No trip history yet
          </Typography>
          <Typography variant="body2" color="text.secondary">
            Your dispatch history will appear here after the first route is assigned.
          </Typography>
        </Paper>
      ) : (
        <Stack spacing={1.5}>
          {trips.map((trip) => (
            <Paper key={trip.id} sx={{ p: 2 }}>
              <Stack direction={{ xs: 'column', md: 'row' }} justifyContent="space-between" spacing={1.5}>
                <Box>
                  <Typography variant="h6">{trip.tripCode}</Typography>
                  <Typography variant="body2" color="text.secondary">
                    {trip.destination}
                  </Typography>
                </Box>
                <Stack direction="row" spacing={1} flexWrap="wrap" useFlexGap>
                  <Chip label={trip.status.replace('_', ' ')} color={trip.status === 'completed' ? 'success' : 'primary'} />
                  <Chip label={trip.truckCode || 'Truck pending'} />
                </Stack>
              </Stack>
              <Typography variant="body2" color="text.secondary" sx={{ mt: 1.25 }}>
                Last update {formatDistanceToNow(new Date(trip.updatedAt || trip.createdAt), { addSuffix: true })}
              </Typography>
              <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 0.5 }}>
                {trip.currentLat !== null && trip.currentLng !== null
                  ? `Latest coordinates: ${trip.currentLat.toFixed(5)}, ${trip.currentLng.toFixed(5)}`
                  : 'No location sync recorded yet.'}
              </Typography>
            </Paper>
          ))}
        </Stack>
      )}
    </Box>
  );
};

export default TripHistory;
