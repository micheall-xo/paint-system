import * as React from 'react';
import { formatDistanceToNow } from 'date-fns';
import { useSearchParams } from 'react-router-dom';
import {
  Alert,
  Box,
  Button,
  Chip,
  CircularProgress,
  Divider,
  Paper,
  Stack,
  Typography,
} from '@mui/material';
import {
  GpsFixed as GpsFixedIcon,
  PauseCircleOutline as PauseCircleOutlineIcon,
  PlayCircleOutline as PlayCircleOutlineIcon,
  TaskAlt as TaskAltIcon,
  TravelExplore as TravelExploreIcon,
} from '@mui/icons-material';
import { getRealtimeStreamUrl } from '../../services/realtime';
import { useAuthStore } from '../../store/authStore';
import FleetMapPanel from '../../components/shared/FleetMapPanel';
import {
  distanceMeters,
  FacilityConfig,
  fetchFacilityConfig,
  fetchFleetTrips,
  fetchFleetTrucks,
  fetchTripLocationHistory,
  fetchTripEvents,
  FleetTrip,
  FleetTruck,
  GeofenceEvent,
  normalizeGeofenceEvent,
  normalizeTripLocationPoint,
  TripLocationPoint,
  updateTripLocation,
  updateTripStatus,
} from '../../services/logistics';

const Tracking: React.FC = () => {
  const accessToken = useAuthStore((state) => state.accessToken);
  const [searchParams, setSearchParams] = useSearchParams();
  const [trips, setTrips] = React.useState<FleetTrip[]>([]);
  const [trucks, setTrucks] = React.useState<FleetTruck[]>([]);
  const [facility, setFacility] = React.useState<FacilityConfig | null>(null);
  const [events, setEvents] = React.useState<GeofenceEvent[]>([]);
  const [locationHistoryByTrip, setLocationHistoryByTrip] = React.useState<Record<string, TripLocationPoint[]>>({});
  const [selectedTripId, setSelectedTripId] = React.useState<string | null>(searchParams.get('trip'));
  const [isLoading, setIsLoading] = React.useState(true);
  const [isLoadingEvents, setIsLoadingEvents] = React.useState(false);
  const [isTracking, setIsTracking] = React.useState(false);
  const [isCompleting, setIsCompleting] = React.useState(false);
  const [statusMessage, setStatusMessage] = React.useState('');
  const [trackerError, setTrackerError] = React.useState('');
  const [lastSyncAt, setLastSyncAt] = React.useState<string | null>(null);
  const watchIdRef = React.useRef<number | null>(null);
  const pollIntervalRef = React.useRef<number | null>(null);
  const selectedTripIdRef = React.useRef<string | null>(selectedTripId);
  const lastSentPositionRef = React.useRef<{ lat: number; lng: number; sentAt: number } | null>(null);
  const hasStartedTrackingRef = React.useRef(false);

  selectedTripIdRef.current = selectedTripId;

  const refreshData = React.useCallback(async () => {
    setIsLoading(true);
    try {
      const [nextTrips, nextTrucks, nextFacility] = await Promise.all([
        fetchFleetTrips(),
        fetchFleetTrucks(),
        fetchFacilityConfig(),
      ]);
      setTrips(nextTrips);
      setTrucks(nextTrucks);
      setFacility(nextFacility);
    } catch (error) {
      console.error('Failed to load driver tracking data', error);
      setTrackerError('Failed to load live tracking data.');
    } finally {
      setIsLoading(false);
    }
  }, []);

  const loadEvents = React.useCallback(async (tripId: string) => {
    setIsLoadingEvents(true);
    try {
      setEvents(await fetchTripEvents(tripId));
    } catch (error) {
      console.error('Failed to load trip events', error);
    } finally {
      setIsLoadingEvents(false);
    }
  }, []);

  const loadTripLocationHistory = React.useCallback(async (tripId: string) => {
    try {
      const points = await fetchTripLocationHistory(tripId);
      setLocationHistoryByTrip((current) => ({ ...current, [tripId]: points }));
    } catch (error) {
      console.error('Failed to load trip location history', error);
    }
  }, []);

  React.useEffect(() => {
    void refreshData();
  }, [refreshData]);

  React.useEffect(() => {
    if (trips.length === 0) {
      setSelectedTripId(null);
      setEvents([]);
      return;
    }

    const requestedTripId = searchParams.get('trip');
    const activeTrip = trips.find((trip) => !['completed', 'cancelled'].includes(trip.status));
    const fallbackTripId = requestedTripId || selectedTripId || activeTrip?.id || trips[0]?.id || null;

    if (fallbackTripId && trips.some((trip) => trip.id === fallbackTripId) && selectedTripId !== fallbackTripId) {
      setSelectedTripId(fallbackTripId);
      setSearchParams({ trip: fallbackTripId }, { replace: true });
      return;
    }

    if (fallbackTripId === null) {
      setSearchParams({}, { replace: true });
    }
  }, [searchParams, selectedTripId, setSearchParams, trips]);

  React.useEffect(() => {
    if (!selectedTripId) {
      setEvents([]);
      return;
    }

    void loadEvents(selectedTripId);
    void loadTripLocationHistory(selectedTripId);
  }, [loadEvents, loadTripLocationHistory, selectedTripId]);

  React.useEffect(() => {
    if (!accessToken || typeof window === 'undefined' || typeof EventSource === 'undefined') {
      return;
    }

    const stream = new EventSource(getRealtimeStreamUrl(accessToken));

    const handleLocation = (event: MessageEvent<string>) => {
      try {
        const payload = JSON.parse(event.data || '{}') as {
          tripId?: string;
          truckId?: string;
          lat?: number;
          lng?: number;
          status?: string;
          locationPoint?: TripLocationPoint | null;
          geofenceEvent?: GeofenceEvent | null;
        };

        if (!payload.tripId) {
          return;
        }

        React.startTransition(() => {
          setTrips((current) =>
            current.map((trip) =>
              trip.id === payload.tripId
                ? {
                    ...trip,
                    currentLat: typeof payload.lat === 'number' ? payload.lat : trip.currentLat,
                    currentLng: typeof payload.lng === 'number' ? payload.lng : trip.currentLng,
                    status: payload.status || trip.status,
                    updatedAt: new Date().toISOString(),
                  }
                : trip
            )
          );

          if (payload.truckId) {
            setTrucks((current) =>
              current.map((truck) =>
                truck.id === payload.truckId
                  ? {
                      ...truck,
                      currentLat: typeof payload.lat === 'number' ? payload.lat : truck.currentLat,
                      currentLng: typeof payload.lng === 'number' ? payload.lng : truck.currentLng,
                      status: payload.status === 'arrived' ? 'arrived' : 'in_transit',
                      updatedAt: new Date().toISOString(),
                    }
                  : truck
              )
            );
          }

          const nextEvent = payload.geofenceEvent ? normalizeGeofenceEvent(payload.geofenceEvent) : null;
          const nextLocationPoint = payload.locationPoint ? normalizeTripLocationPoint(payload.locationPoint) : null;

          if (nextLocationPoint) {
            setLocationHistoryByTrip((current) => {
              const existing = current[payload.tripId!] || [];
              if (existing.some((entry) => entry.id === nextLocationPoint.id)) {
                return current;
              }

              return {
                ...current,
                [payload.tripId!]: [...existing, nextLocationPoint].slice(-200),
              };
            });
          }

          if (nextEvent && payload.tripId === selectedTripIdRef.current) {
            setEvents((current) => {
              if (current.some((entry) => entry.id === nextEvent.id)) {
                return current;
              }
              return [nextEvent, ...current];
            });
          }
        });
      } catch (error) {
        console.error('Failed to process driver realtime location', error);
      }
    };

    const handleEvent = (event: MessageEvent<string>) => {
      try {
        const payload = JSON.parse(event.data || '{}') as { tripId?: string; status?: string };
        void refreshData();
        if (payload.tripId && payload.tripId === selectedTripIdRef.current) {
          void loadEvents(payload.tripId);
        }
      } catch (error) {
        console.error('Failed to process driver realtime event', error);
      }
    };

    stream.addEventListener('fleet.location', handleLocation as EventListener);
    stream.addEventListener('fleet.event', handleEvent as EventListener);

    return () => {
      stream.removeEventListener('fleet.location', handleLocation as EventListener);
      stream.removeEventListener('fleet.event', handleEvent as EventListener);
      stream.close();
    };
  }, [accessToken, loadEvents, refreshData]);

  React.useEffect(() => {
    return () => {
      if (watchIdRef.current !== null && typeof navigator !== 'undefined' && 'geolocation' in navigator) {
        navigator.geolocation.clearWatch(watchIdRef.current);
      }
      if (pollIntervalRef.current !== null && typeof window !== 'undefined') {
        window.clearInterval(pollIntervalRef.current);
      }
    };
  }, []);

  const selectedTrip = React.useMemo(
    () => trips.find((trip) => trip.id === selectedTripId) || trips[0] || null,
    [selectedTripId, trips]
  );

  const selectedTruck = React.useMemo(() => {
    if (!selectedTrip) {
      return null;
    }
    return trucks.find((truck) => truck.id === selectedTrip.truckId) || null;
  }, [selectedTrip, trucks]);

  const pushLocation = React.useCallback(
    async (lat: number, lng: number, force = false) => {
      const activeTripId = selectedTripIdRef.current;
      if (!activeTripId) {
        return;
      }

      const previous = lastSentPositionRef.current;
      const now = Date.now();
      if (
        !force &&
        previous &&
        now - previous.sentAt < 4000 &&
        distanceMeters(previous.lat, previous.lng, lat, lng) < 5
      ) {
        return;
      }

      const response = await updateTripLocation(activeTripId, lat, lng);
      lastSentPositionRef.current = { lat, lng, sentAt: now };
      if (response.locationPoint) {
        setLocationHistoryByTrip((current) => {
          const existing = current[activeTripId] || [];
          if (existing.some((entry) => entry.id === response.locationPoint.id)) {
            return current;
          }

          return {
            ...current,
            [activeTripId]: [...existing, response.locationPoint].slice(-200),
          };
        });
      }
      setLastSyncAt(new Date().toISOString());
      setTrackerError('');
    },
    []
  );

  const stopTracking = React.useCallback(() => {
    if (watchIdRef.current !== null && typeof navigator !== 'undefined' && 'geolocation' in navigator) {
      navigator.geolocation.clearWatch(watchIdRef.current);
      watchIdRef.current = null;
    }
    if (pollIntervalRef.current !== null && typeof window !== 'undefined') {
      window.clearInterval(pollIntervalRef.current);
      pollIntervalRef.current = null;
    }
    setIsTracking(false);
    setStatusMessage('Live tracking paused.');
  }, []);

  const startTracking = React.useCallback(async () => {
    if (!selectedTrip) {
      setTrackerError('No trip is selected for tracking.');
      return;
    }

    if (typeof navigator === 'undefined' || !('geolocation' in navigator)) {
      setTrackerError('Geolocation is not available in this browser.');
      return;
    }

    if (watchIdRef.current !== null) {
      navigator.geolocation.clearWatch(watchIdRef.current);
      watchIdRef.current = null;
    }
    if (pollIntervalRef.current !== null) {
      window.clearInterval(pollIntervalRef.current);
      pollIntervalRef.current = null;
    }

    setTrackerError('');
    setStatusMessage('Live tracking is running. Keep this screen open while driving.');
    hasStartedTrackingRef.current = true;

    watchIdRef.current = navigator.geolocation.watchPosition(
      (position) => {
        const lat = position.coords.latitude;
        const lng = position.coords.longitude;

        React.startTransition(() => {
          setTrips((current) =>
            current.map((trip) =>
              trip.id === selectedTripIdRef.current
                ? {
                    ...trip,
                    currentLat: lat,
                    currentLng: lng,
                    updatedAt: new Date().toISOString(),
                  }
                : trip
            )
          );
          setTrucks((current) =>
            current.map((truck) =>
              truck.id === selectedTrip.truckId
                ? {
                    ...truck,
                    currentLat: lat,
                    currentLng: lng,
                    updatedAt: new Date().toISOString(),
                  }
                : truck
            )
          );
        });

        void pushLocation(lat, lng).catch((error) => {
          console.error('Failed to push live driver location', error);
          setTrackerError('Live location update failed.');
        });
      },
      (error) => {
        setTrackerError(error.message || 'Failed to read device location.');
        if (pollIntervalRef.current !== null) {
          window.clearInterval(pollIntervalRef.current);
          pollIntervalRef.current = null;
        }
        setIsTracking(false);
      },
      {
        enableHighAccuracy: true,
        maximumAge: 5000,
        timeout: 15000,
      }
    );

    pollIntervalRef.current = window.setInterval(() => {
      navigator.geolocation.getCurrentPosition(
        (position) => {
          void pushLocation(position.coords.latitude, position.coords.longitude).catch((error) => {
            console.error('Failed to poll live driver location', error);
          });
        },
        () => undefined,
        {
          enableHighAccuracy: true,
          maximumAge: 3000,
          timeout: 10000,
        }
      );
    }, 5000);

    setIsTracking(true);
  }, [pushLocation, selectedTrip]);

  React.useEffect(() => {
    if (!selectedTrip || isTracking || watchIdRef.current !== null || typeof navigator === 'undefined') {
      return;
    }

    const permissionsApi = (navigator as Navigator & {
      permissions?: { query: (descriptor: { name: string }) => Promise<{ state: string }> };
    }).permissions;

    if (hasStartedTrackingRef.current) {
      void startTracking();
      return;
    }

    if (!permissionsApi?.query) {
      return;
    }

    void permissionsApi
      .query({ name: 'geolocation' })
      .then((result) => {
        if (result.state === 'granted') {
          void startTracking();
        }
      })
      .catch(() => undefined);
  }, [isTracking, selectedTrip, startTracking]);

  const handleManualSync = async () => {
    if (!selectedTrip) {
      setTrackerError('No active trip is available for a location update.');
      return;
    }

    if (typeof navigator === 'undefined' || !('geolocation' in navigator)) {
      setTrackerError('Geolocation is not available in this browser.');
      return;
    }

    setStatusMessage('Reading current location...');
    navigator.geolocation.getCurrentPosition(
      async (position) => {
        try {
          await pushLocation(position.coords.latitude, position.coords.longitude, true);
          if (!isTracking) {
            await startTracking();
          }
          setStatusMessage('Location sent to dispatch.');
        } catch (error) {
          console.error('Failed to send current location', error);
          setTrackerError('Location could not be sent right now.');
        }
      },
      (error) => {
        setTrackerError(error.message || 'Failed to fetch current location.');
      },
      {
        enableHighAccuracy: true,
        maximumAge: 5000,
        timeout: 15000,
      }
    );
  };

  const handleCompleteTrip = async () => {
    if (!selectedTrip) {
      return;
    }

    setIsCompleting(true);
    try {
      await updateTripStatus(selectedTrip.id, 'completed');
      stopTracking();
      setStatusMessage(`Trip ${selectedTrip.tripCode} marked as completed.`);
      await refreshData();
    } catch (error) {
      console.error('Failed to complete trip', error);
      setTrackerError('Unable to complete this trip right now.');
    } finally {
      setIsCompleting(false);
    }
  };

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
            Live Driver Tracking
          </Typography>
          <Typography variant="body2" color="text.secondary">
            Broadcast your truck position back to dispatch while keeping delivery milestones visible inside the same app.
          </Typography>
        </Box>
        <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1}>
          <Button
            variant="outlined"
            startIcon={<GpsFixedIcon />}
            onClick={() => void handleManualSync()}
            disabled={!selectedTrip}
          >
            Send location now
          </Button>
          <Button
            variant={isTracking ? 'outlined' : 'contained'}
            color={isTracking ? 'warning' : 'primary'}
            startIcon={isTracking ? <PauseCircleOutlineIcon /> : <PlayCircleOutlineIcon />}
            onClick={isTracking ? stopTracking : () => void startTracking()}
            disabled={!selectedTrip}
          >
            {isTracking ? 'Pause tracking' : 'Start tracking'}
          </Button>
          <Button
            variant="contained"
            color="success"
            startIcon={<TaskAltIcon />}
            onClick={() => void handleCompleteTrip()}
            disabled={!selectedTrip || isCompleting}
          >
            {isCompleting ? 'Completing...' : 'Complete trip'}
          </Button>
        </Stack>
      </Stack>

      {trackerError && (
        <Alert severity="error" sx={{ mb: 2 }}>
          {trackerError}
        </Alert>
      )}

      {statusMessage && (
        <Alert severity="info" sx={{ mb: 2 }}>
          {statusMessage}
        </Alert>
      )}

      {isLoading ? (
        <Box sx={{ minHeight: 300, display: 'grid', placeItems: 'center' }}>
          <CircularProgress />
        </Box>
      ) : (
        <>
          <Stack direction={{ xs: 'column', lg: 'row' }} spacing={2} sx={{ mb: 3 }}>
            <Paper sx={{ flex: 1, p: 2.5 }}>
              <Typography variant="subtitle1" gutterBottom>
                Active trip
              </Typography>
              <Typography variant="h5">{selectedTrip?.tripCode || 'No active trip'}</Typography>
              <Typography variant="body2" color="text.secondary">
                {selectedTrip ? selectedTrip.destination : 'Dispatch has not assigned a route yet.'}
              </Typography>
            </Paper>
            <Paper sx={{ flex: 1, p: 2.5 }}>
              <Typography variant="subtitle1" gutterBottom>
                Tracker state
              </Typography>
              <Typography variant="h5">{isTracking ? 'Streaming live' : 'Paused'}</Typography>
              <Typography variant="body2" color="text.secondary">
                {lastSyncAt ? `Last sync ${formatDistanceToNow(new Date(lastSyncAt), { addSuffix: true })}` : 'No location sync has been sent yet.'}
              </Typography>
            </Paper>
            <Paper sx={{ flex: 1, p: 2.5 }}>
              <Typography variant="subtitle1" gutterBottom>
                Truck
              </Typography>
              <Typography variant="h5">{selectedTruck?.truckCode || 'Waiting for truck'}</Typography>
              <Typography variant="body2" color="text.secondary">
                {selectedTruck?.gpsDeviceId ? `Tracker ${selectedTruck.gpsDeviceId}` : 'Truck assignment will appear here.'}
              </Typography>
            </Paper>
          </Stack>

          <Stack direction={{ xs: 'column', xl: 'row' }} spacing={2.5}>
            <Stack spacing={2.5} sx={{ flex: 1 }}>
              <FleetMapPanel
                title={selectedTrip ? `${selectedTrip.tripCode} route map` : 'Driver map'}
                subtitle={
                  selectedTrip
                    ? `${selectedTrip.truckCode || 'Truck'} to ${selectedTrip.destination}`
                    : 'Location updates appear here once a trip is assigned.'
                }
                facility={facility}
                destination={
                  selectedTrip
                    ? {
                        label: selectedTrip.destination,
                        lat: selectedTrip.destinationLat,
                        lng: selectedTrip.destinationLng,
                      }
                    : null
                }
                vehicle={
                  selectedTrip
                    ? {
                        label: selectedTrip.truckCode || 'Truck',
                        lat: selectedTrip.currentLat,
                        lng: selectedTrip.currentLng,
                        status: isTracking ? 'live' : selectedTrip.status,
                      }
                    : null
                }
                path={selectedTrip ? locationHistoryByTrip[selectedTrip.id] || [] : []}
                hint="This operational map is optimized for dispatch tracking. Keep browser permissions enabled so the truck location can continue updating."
              />

              <Paper sx={{ p: 2.5 }}>
                <Stack direction="row" justifyContent="space-between" alignItems="center" sx={{ mb: 1.5 }}>
                  <Typography variant="h6">Trip milestones</Typography>
                  {selectedTrip && <Chip label={selectedTrip.status.replace('_', ' ')} color="primary" />}
                </Stack>
                {isLoadingEvents ? (
                  <Box sx={{ minHeight: 180, display: 'grid', placeItems: 'center' }}>
                    <CircularProgress size={24} />
                  </Box>
                ) : events.length === 0 ? (
                  <Typography variant="body2" color="text.secondary">
                    Departure, return, and destination events will appear once the truck starts moving.
                  </Typography>
                ) : (
                  <Stack spacing={1.25}>
                    {events.map((event) => (
                      <Paper key={event.id} variant="outlined" sx={{ p: 1.5 }}>
                        <Stack direction="row" justifyContent="space-between" spacing={1}>
                          <Typography variant="subtitle2">{(event.eventType || 'event').replace(/_/g, ' ')}</Typography>
                          <Typography variant="caption" color="text.secondary">
                            {formatDistanceToNow(new Date(event.recordedAt), { addSuffix: true })}
                          </Typography>
                        </Stack>
                        <Typography variant="caption" color="text.secondary">
                          {event.latitude.toFixed(5)}, {event.longitude.toFixed(5)}
                        </Typography>
                      </Paper>
                    ))}
                  </Stack>
                )}
              </Paper>
            </Stack>

            <Paper sx={{ width: { xs: '100%', xl: 360 }, overflow: 'hidden' }}>
              <Stack direction="row" justifyContent="space-between" alignItems="center" sx={{ px: 2.5, py: 2 }}>
                <Typography variant="h6">Assigned trips</Typography>
                <Chip label={`${trips.length} total`} />
              </Stack>
              <Divider />
              {trips.length === 0 ? (
                <Box sx={{ p: 3 }}>
                  <Typography variant="body2" color="text.secondary">
                    You have no delivery routes assigned right now.
                  </Typography>
                </Box>
              ) : (
                <Stack spacing={1} sx={{ p: 1.25 }}>
                  {trips.map((trip) => (
                    <Paper
                      key={trip.id}
                      variant={trip.id === selectedTrip?.id ? 'elevation' : 'outlined'}
                      sx={{ p: 1.5, cursor: 'pointer' }}
                      onClick={() => {
                        setSelectedTripId(trip.id);
                        setSearchParams({ trip: trip.id }, { replace: true });
                      }}
                    >
                      <Stack direction="row" justifyContent="space-between" spacing={1} sx={{ mb: 0.75 }}>
                        <Typography variant="subtitle2">{trip.tripCode}</Typography>
                        <Chip size="small" label={trip.status.replace('_', ' ')} />
                      </Stack>
                      <Typography variant="body2" color="text.secondary">
                        {trip.destination}
                      </Typography>
                      <Typography variant="caption" color="text.secondary" sx={{ display: 'block', mt: 0.75 }}>
                        {trip.currentLat !== null && trip.currentLng !== null
                          ? `Last point ${trip.currentLat.toFixed(5)}, ${trip.currentLng.toFixed(5)}`
                          : 'Waiting for first tracker position'}
                      </Typography>
                    </Paper>
                  ))}
                </Stack>
              )}

              <Divider />
              <Box sx={{ p: 2.5 }}>
                <Stack direction="row" spacing={1.25} alignItems="center" sx={{ mb: 1 }}>
                  <TravelExploreIcon color="primary" />
                  <Typography variant="subtitle1">Driver guidance</Typography>
                </Stack>
                <Typography variant="body2" color="text.secondary">
                  Tracking keeps pushing the driver position automatically once location permission is granted. If GPS is weak, use "Send location now" after the browser regains signal.
                </Typography>
              </Box>
            </Paper>
          </Stack>
        </>
      )}
    </Box>
  );
};

export default Tracking;
