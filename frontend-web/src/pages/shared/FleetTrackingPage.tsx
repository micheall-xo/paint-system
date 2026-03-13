import * as React from 'react';
import { formatDistanceToNow } from 'date-fns';
import { useSearchParams } from 'react-router-dom';
import {
  Alert,
  Box,
  Button,
  Chip,
  CircularProgress,
  Dialog,
  DialogActions,
  DialogContent,
  DialogTitle,
  Divider,
  List,
  ListItemButton,
  ListItemText,
  MenuItem,
  Paper,
  Stack,
  TextField,
  Typography,
} from '@mui/material';
import {
  AddRoad as AddRoadIcon,
  AltRoute as AltRouteIcon,
  LocalShipping as LocalShippingIcon,
  Refresh as RefreshIcon,
  Room as RoomIcon,
} from '@mui/icons-material';
import { getRealtimeStreamUrl } from '../../services/realtime';
import { useAuthStore } from '../../store/authStore';
import FleetMapPanel from '../../components/shared/FleetMapPanel';
import WorldMapSelector from '../../components/shared/WorldMapSelector';
import {
  CreateTripPayload,
  createFleetTrip,
  createFleetTruck,
  DriverDirectoryEntry,
  FacilityConfig,
  fetchFacilityConfig,
  fetchFleetDrivers,
  fetchFleetTrips,
  fetchFleetTrucks,
  fetchTripLocationHistory,
  fetchTripEvents,
  FleetTrip,
  FleetTruck,
  GeofenceEvent,
  getDriverDisplayName,
  normalizeGeofenceEvent,
  normalizeTripLocationPoint,
  TripLocationPoint,
  updateFacilityConfig,
} from '../../services/logistics';

const sortTrips = (items: FleetTrip[]) =>
  [...items].sort((left, right) => new Date(right.updatedAt || right.createdAt).getTime() - new Date(left.updatedAt || left.createdAt).getTime());

const statusChipColor = (status: string) => {
  switch (status) {
    case 'completed':
      return 'success';
    case 'arrived':
      return 'info';
    case 'en_route':
    case 'in_transit':
      return 'primary';
    case 'cancelled':
      return 'error';
    case 'assigned':
      return 'warning';
    default:
      return 'default';
  }
};

const eventLabels: Record<string, string> = {
  left_facility: 'Left facility',
  returned_to_facility: 'Returned to facility',
  entered_destination: 'Reached destination',
  left_destination: 'Left destination',
};

const emptyTruckForm = {
  truckCode: '',
  gpsDeviceId: '',
  currentDriverId: '',
};

const emptyTripForm = {
  tripCode: '',
  truckId: '',
  driverId: '',
  destination: '',
  destinationLat: '',
  destinationLng: '',
  startTime: '',
};

const emptyFacilityForm = {
  name: 'Main Dispatch Hub',
  lat: '',
  lng: '',
  radiusMeters: '300',
};

const FleetTrackingPage: React.FC = () => {
  const accessToken = useAuthStore((state) => state.accessToken);
  const [searchParams, setSearchParams] = useSearchParams();
  const [trucks, setTrucks] = React.useState<FleetTruck[]>([]);
  const [trips, setTrips] = React.useState<FleetTrip[]>([]);
  const [drivers, setDrivers] = React.useState<DriverDirectoryEntry[]>([]);
  const [facility, setFacility] = React.useState<FacilityConfig | null>(null);
  const [events, setEvents] = React.useState<GeofenceEvent[]>([]);
  const [locationHistoryByTrip, setLocationHistoryByTrip] = React.useState<Record<string, TripLocationPoint[]>>({});
  const [selectedTripId, setSelectedTripId] = React.useState<string | null>(searchParams.get('trip'));
  const [isLoading, setIsLoading] = React.useState(true);
  const [isLoadingEvents, setIsLoadingEvents] = React.useState(false);
  const [errorMessage, setErrorMessage] = React.useState('');
  const [statusMessage, setStatusMessage] = React.useState('');
  const [facilityDialogOpen, setFacilityDialogOpen] = React.useState(false);
  const [truckDialogOpen, setTruckDialogOpen] = React.useState(false);
  const [tripDialogOpen, setTripDialogOpen] = React.useState(false);
  const [facilityForm, setFacilityForm] = React.useState(emptyFacilityForm);
  const [truckForm, setTruckForm] = React.useState(emptyTruckForm);
  const [tripForm, setTripForm] = React.useState(emptyTripForm);
  const [isSubmittingFacility, setIsSubmittingFacility] = React.useState(false);
  const [isSubmittingTruck, setIsSubmittingTruck] = React.useState(false);
  const [isSubmittingTrip, setIsSubmittingTrip] = React.useState(false);
  const selectedTripIdRef = React.useRef<string | null>(selectedTripId);

  selectedTripIdRef.current = selectedTripId;

  const refreshData = React.useCallback(async () => {
    setIsLoading(true);
    setErrorMessage('');
    try {
      const [nextTrucks, nextTrips, nextDrivers, nextFacility] = await Promise.allSettled([
        fetchFleetTrucks(),
        fetchFleetTrips(),
        fetchFleetDrivers(),
        fetchFacilityConfig(),
      ]);

      const failures: string[] = [];

      if (nextTrucks.status === 'fulfilled') {
        setTrucks(nextTrucks.value);
      } else {
        failures.push('trucks');
        console.error('Failed to load fleet trucks', nextTrucks.reason);
      }

      if (nextTrips.status === 'fulfilled') {
        setTrips(sortTrips(nextTrips.value));
      } else {
        failures.push('trips');
        console.error('Failed to load fleet trips', nextTrips.reason);
      }

      if (nextDrivers.status === 'fulfilled') {
        setDrivers(nextDrivers.value);
      } else {
        failures.push('drivers');
        console.error('Failed to load fleet drivers', nextDrivers.reason);
      }

      if (nextFacility.status === 'fulfilled') {
        setFacility(nextFacility.value);
      } else {
        failures.push('facility');
        console.error('Failed to load facility config', nextFacility.reason);
      }

      if (failures.length > 0) {
        setErrorMessage(
          failures.length === 4
            ? 'Failed to load fleet tracking data.'
            : `Some fleet data could not be loaded: ${failures.join(', ')}.`
        );
      }
    } catch (error) {
      console.error('Failed to load fleet data', error);
      setErrorMessage('Failed to load fleet tracking data.');
    } finally {
      setIsLoading(false);
    }
  }, []);

  const loadTripEvents = React.useCallback(async (tripId: string) => {
    setIsLoadingEvents(true);
    try {
      const nextEvents = await fetchTripEvents(tripId);
      setEvents(nextEvents);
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
    const activeTrips = trips.filter((trip) => !['completed', 'cancelled'].includes(trip.status));
    const fallbackTripId = requestedTripId || selectedTripId || activeTrips[0]?.id || trips[0]?.id || null;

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

    void loadTripEvents(selectedTripId);
    void loadTripLocationHistory(selectedTripId);
  }, [loadTripEvents, loadTripLocationHistory, selectedTripId]);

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
            sortTrips(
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
        console.error('Failed to process realtime fleet location event', error);
      }
    };

    const handleEvent = (event: MessageEvent<string>) => {
      try {
        const payload = JSON.parse(event.data || '{}') as { tripId?: string };
        void refreshData();
        if (payload.tripId && payload.tripId === selectedTripIdRef.current) {
          void loadTripEvents(payload.tripId);
        }
      } catch (error) {
        console.error('Failed to process realtime fleet event', error);
      }
    };

    stream.addEventListener('fleet.location', handleLocation as EventListener);
    stream.addEventListener('fleet.event', handleEvent as EventListener);

    return () => {
      stream.removeEventListener('fleet.location', handleLocation as EventListener);
      stream.removeEventListener('fleet.event', handleEvent as EventListener);
      stream.close();
    };
  }, [accessToken, loadTripEvents, refreshData]);

  const selectedTrip = React.useMemo(
    () => trips.find((trip) => trip.id === selectedTripId) || trips[0] || null,
    [selectedTripId, trips]
  );

  const activeTrips = React.useMemo(
    () => trips.filter((trip) => !['completed', 'cancelled'].includes(trip.status)),
    [trips]
  );

  const inTransitTrucks = React.useMemo(
    () => trucks.filter((truck) => ['assigned', 'in_transit', 'arrived'].includes(truck.status)),
    [trucks]
  );

  const idleTrucks = React.useMemo(
    () => trucks.filter((truck) => truck.status === 'idle'),
    [trucks]
  );

  const selectedDestinationCoords = React.useMemo(() => {
    const lat = Number(tripForm.destinationLat);
    const lng = Number(tripForm.destinationLng);

    if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
      return null;
    }

    return { lat, lng };
  }, [tripForm.destinationLat, tripForm.destinationLng]);

  const selectedFacilityCoords = React.useMemo(() => {
    const lat = Number(facilityForm.lat);
    const lng = Number(facilityForm.lng);

    if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
      return null;
    }

    return { lat, lng };
  }, [facilityForm.lat, facilityForm.lng]);

  const handleSelectTrip = (tripId: string) => {
    setSelectedTripId(tripId);
    setSearchParams({ trip: tripId }, { replace: true });
  };

  const handleOpenFacilityDialog = () => {
    setFacilityForm({
      name: facility?.name || 'Main Dispatch Hub',
      lat: facility?.lat !== null && facility?.lat !== undefined ? String(facility.lat) : '',
      lng: facility?.lng !== null && facility?.lng !== undefined ? String(facility.lng) : '',
      radiusMeters: facility?.radiusMeters ? String(facility.radiusMeters) : '300',
    });
    setFacilityDialogOpen(true);
  };

  const handleSaveFacility = async () => {
    if (!facilityForm.name.trim()) {
      setStatusMessage('Facility name is required.');
      return;
    }

    if (!selectedFacilityCoords) {
      setStatusMessage('Pin the facility on the map before saving.');
      return;
    }

    const radiusMeters = Number(facilityForm.radiusMeters);
    if (!Number.isFinite(radiusMeters) || radiusMeters < 10) {
      setStatusMessage('Facility radius must be at least 10 meters.');
      return;
    }

    setIsSubmittingFacility(true);
    setStatusMessage('');
    try {
      const nextFacility = await updateFacilityConfig({
        name: facilityForm.name.trim(),
        lat: selectedFacilityCoords.lat,
        lng: selectedFacilityCoords.lng,
        radiusMeters,
      });
      setFacility(nextFacility);
      setFacilityDialogOpen(false);
      setStatusMessage('Facility location saved. Departure detection is now tied to the pinned yard.');
      await refreshData();
    } catch (error) {
      console.error('Failed to save facility config', error);
      setStatusMessage('Facility location could not be saved.');
    } finally {
      setIsSubmittingFacility(false);
    }
  };

  const handleCreateTruck = async () => {
    if (!truckForm.truckCode.trim() || !truckForm.gpsDeviceId.trim()) {
      setStatusMessage('Truck code and tracker device ID are required.');
      return;
    }

    setIsSubmittingTruck(true);
    setStatusMessage('');
    try {
      await createFleetTruck({
        truckCode: truckForm.truckCode.trim(),
        gpsDeviceId: truckForm.gpsDeviceId.trim(),
        currentDriverId: truckForm.currentDriverId || undefined,
      });
      setTruckForm(emptyTruckForm);
      setTruckDialogOpen(false);
      setStatusMessage('Truck registered successfully.');
      await refreshData();
    } catch (error) {
      console.error('Failed to create truck', error);
      setStatusMessage('Truck registration failed.');
    } finally {
      setIsSubmittingTruck(false);
    }
  };

  const handleCreateTrip = async () => {
    if (!tripForm.tripCode.trim() || !tripForm.truckId || !tripForm.driverId || !tripForm.destination.trim()) {
      setStatusMessage('Trip code, truck, driver, and destination are required.');
      return;
    }

    if (!selectedDestinationCoords) {
      setStatusMessage('Pick the destination on the world map before dispatching the trip.');
      return;
    }

    setIsSubmittingTrip(true);
    setStatusMessage('');
    try {
      const payload: CreateTripPayload = {
        tripCode: tripForm.tripCode.trim(),
        truckId: tripForm.truckId,
        driverId: tripForm.driverId,
        destination: tripForm.destination.trim(),
        destinationLat: selectedDestinationCoords.lat,
        destinationLng: selectedDestinationCoords.lng,
      };

      if (tripForm.startTime) {
        payload.startTime = new Date(tripForm.startTime).toISOString();
      }

      const createdTrip = await createFleetTrip(payload);
      setTripForm(emptyTripForm);
      setTripDialogOpen(false);
      setStatusMessage(`Trip ${createdTrip.tripCode} was dispatched.`);
      await refreshData();
      handleSelectTrip(createdTrip.id);
    } catch (error) {
      console.error('Failed to create trip', error);
      setStatusMessage('Trip dispatch failed.');
    } finally {
      setIsSubmittingTrip(false);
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
            Fleet Tracking
          </Typography>
          <Typography variant="body2" color="text.secondary">
            Dispatch company trucks, monitor live delivery movement, and react the moment a vehicle leaves the facility.
          </Typography>
        </Box>
        <Stack direction={{ xs: 'column', sm: 'row' }} spacing={1}>
          <Button variant="outlined" startIcon={<RoomIcon />} onClick={handleOpenFacilityDialog}>
            Set facility
          </Button>
          <Button variant="outlined" startIcon={<AddRoadIcon />} onClick={() => setTruckDialogOpen(true)}>
            Register truck
          </Button>
          <Button variant="contained" startIcon={<AltRouteIcon />} onClick={() => setTripDialogOpen(true)}>
            Dispatch trip
          </Button>
          <Button variant="outlined" startIcon={<RefreshIcon />} onClick={() => void refreshData()}>
            Refresh
          </Button>
        </Stack>
      </Stack>

      {!facility?.isConfigured && (
        <Alert severity="warning" sx={{ mb: 2 }}>
          Facility coordinates are not configured yet. Use "Set facility" to pin the yard on the map so departure detection can run automatically.
        </Alert>
      )}

      {errorMessage && (
        <Alert severity="error" sx={{ mb: 2 }}>
          {errorMessage}
        </Alert>
      )}

      {statusMessage && (
        <Alert severity="info" sx={{ mb: 2 }}>
          {statusMessage}
        </Alert>
      )}

      <Stack direction={{ xs: 'column', lg: 'row' }} spacing={2} sx={{ mb: 3 }}>
        <Paper sx={{ flex: 1, p: 2.5 }}>
          <Stack direction="row" spacing={1.5} alignItems="center" sx={{ mb: 1 }}>
            <AltRouteIcon color="primary" />
            <Typography variant="subtitle1">Active deliveries</Typography>
          </Stack>
          <Typography variant="h3">{activeTrips.length}</Typography>
          <Typography variant="body2" color="text.secondary">
            Trips currently assigned, moving, or arriving.
          </Typography>
        </Paper>
        <Paper sx={{ flex: 1, p: 2.5 }}>
          <Stack direction="row" spacing={1.5} alignItems="center" sx={{ mb: 1 }}>
            <LocalShippingIcon color="primary" />
            <Typography variant="subtitle1">Trucks on the road</Typography>
          </Stack>
          <Typography variant="h3">{inTransitTrucks.length}</Typography>
          <Typography variant="body2" color="text.secondary">
            Includes assigned, in-transit, and arrived vehicles.
          </Typography>
        </Paper>
        <Paper sx={{ flex: 1, p: 2.5 }}>
          <Stack direction="row" spacing={1.5} alignItems="center" sx={{ mb: 1 }}>
            <RoomIcon color="primary" />
            <Typography variant="subtitle1">Ready trucks</Typography>
          </Stack>
          <Typography variant="h3">{idleTrucks.length}</Typography>
          <Typography variant="body2" color="text.secondary">
            Available for the next dispatch wave.
          </Typography>
        </Paper>
      </Stack>

      {isLoading ? (
        <Box sx={{ minHeight: 360, display: 'grid', placeItems: 'center' }}>
          <CircularProgress />
        </Box>
      ) : (
        <Stack direction={{ xs: 'column', xl: 'row' }} spacing={2.5} alignItems="stretch">
          <Paper sx={{ width: { xs: '100%', xl: 360 }, overflow: 'hidden' }}>
            <Stack direction="row" justifyContent="space-between" alignItems="center" sx={{ px: 2.5, py: 2 }}>
              <Typography variant="h6">Live trips</Typography>
              <Chip label={`${activeTrips.length} active`} color={activeTrips.length > 0 ? 'primary' : 'default'} />
            </Stack>
            <Divider />
            {trips.length === 0 ? (
              <Box sx={{ p: 3 }}>
                <Typography variant="h6" gutterBottom>
                  No trips yet
                </Typography>
                <Typography variant="body2" color="text.secondary">
                  Dispatch a truck to start live fleet monitoring.
                </Typography>
              </Box>
            ) : (
              <List disablePadding sx={{ p: 1.25 }}>
                {trips.map((trip) => (
                  <ListItemButton
                    key={trip.id}
                    selected={trip.id === selectedTrip?.id}
                    onClick={() => handleSelectTrip(trip.id)}
                    alignItems="flex-start"
                    sx={{ borderRadius: 2, mb: 0.75 }}
                  >
                    <ListItemText
                      primary={
                        <Stack direction="row" justifyContent="space-between" spacing={1}>
                          <Typography variant="subtitle2" sx={{ fontWeight: 700 }}>
                            {trip.tripCode}
                          </Typography>
                          <Chip size="small" color={statusChipColor(trip.status) as any} label={trip.status.replace('_', ' ')} />
                        </Stack>
                      }
                      secondary={
                        <Stack spacing={0.75} sx={{ mt: 0.75 }}>
                          <Typography variant="body2" color="text.secondary">
                            {trip.destination}
                          </Typography>
                          <Typography variant="caption" color="text.secondary">
                            {trip.driverName || trip.driverEmail || 'Unassigned driver'} | {trip.truckCode || 'Truck pending'}
                          </Typography>
                          <Typography variant="caption" color="text.secondary">
                            Updated {formatDistanceToNow(new Date(trip.updatedAt || trip.createdAt), { addSuffix: true })}
                          </Typography>
                        </Stack>
                      }
                    />
                  </ListItemButton>
                ))}
              </List>
            )}
          </Paper>

          <Stack spacing={2.5} sx={{ flex: 1 }}>
            <FleetMapPanel
              title={selectedTrip ? `${selectedTrip.tripCode} tracking map` : 'Fleet map'}
              subtitle={
                selectedTrip
                  ? `${selectedTrip.truckCode || 'Truck'} heading to ${selectedTrip.destination}`
                  : 'Select a trip to inspect its live route.'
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
                      status: selectedTrip.status,
                    }
                  : null
              }
              path={selectedTrip ? locationHistoryByTrip[selectedTrip.id] || [] : []}
              hint={
                selectedTrip
                  ? 'Managers and admins receive live updates through the app as the truck departs, travels, and reaches the destination.'
                  : 'The route line becomes more precise once facility and destination coordinates are configured.'
              }
            />

            <Stack direction={{ xs: 'column', lg: 'row' }} spacing={2.5}>
              <Paper sx={{ flex: 1, p: 2.5 }}>
                <Typography variant="h6" gutterBottom>
                  Trip details
                </Typography>
                {selectedTrip ? (
                  <Stack spacing={1.25}>
                    <Stack direction="row" spacing={1} flexWrap="wrap" useFlexGap>
                      <Chip color={statusChipColor(selectedTrip.status) as any} label={selectedTrip.status.replace('_', ' ')} />
                      <Chip label={selectedTrip.truckCode || 'Truck pending'} />
                      <Chip label={selectedTrip.driverName || selectedTrip.driverEmail || 'Driver pending'} />
                    </Stack>
                    <Typography variant="body2" color="text.secondary">
                      Destination: {selectedTrip.destination}
                    </Typography>
                    <Typography variant="body2" color="text.secondary">
                      Tracker device: {selectedTrip.gpsDeviceId || 'Unknown'}
                    </Typography>
                    <Typography variant="body2" color="text.secondary">
                      Last location:{' '}
                      {selectedTrip.currentLat !== null && selectedTrip.currentLng !== null
                        ? `${selectedTrip.currentLat.toFixed(5)}, ${selectedTrip.currentLng.toFixed(5)}`
                        : 'Waiting for tracker update'}
                    </Typography>
                    <Typography variant="body2" color="text.secondary">
                      Last updated {formatDistanceToNow(new Date(selectedTrip.updatedAt || selectedTrip.createdAt), { addSuffix: true })}
                    </Typography>
                  </Stack>
                ) : (
                  <Typography variant="body2" color="text.secondary">
                    Choose a trip from the left to inspect vehicle movement and trip milestones.
                  </Typography>
                )}
              </Paper>

              <Paper sx={{ flex: 1, p: 2.5 }}>
                <Typography variant="h6" gutterBottom>
                  Facility events
                </Typography>
                {isLoadingEvents ? (
                  <Box sx={{ minHeight: 180, display: 'grid', placeItems: 'center' }}>
                    <CircularProgress size={24} />
                  </Box>
                ) : events.length === 0 ? (
                  <Typography variant="body2" color="text.secondary">
                    Geofence events will appear here when the truck leaves the facility, returns, or reaches the destination.
                  </Typography>
                ) : (
                  <Stack spacing={1.25}>
                    {events.slice(0, 6).map((event) => (
                      <Paper key={event.id} variant="outlined" sx={{ p: 1.5 }}>
                        <Stack direction="row" justifyContent="space-between" spacing={1}>
                          <Typography variant="subtitle2">{eventLabels[event.eventType] || event.eventType}</Typography>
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

            <Paper sx={{ p: 2.5 }}>
              <Typography variant="h6" gutterBottom>
                Fleet roster
              </Typography>
              {trucks.length === 0 ? (
                <Typography variant="body2" color="text.secondary">
                  No trucks have been registered yet.
                </Typography>
              ) : (
                <Stack spacing={1.25}>
                  {trucks.map((truck) => (
                    <Paper key={truck.id} variant="outlined" sx={{ p: 1.5 }}>
                      <Stack direction={{ xs: 'column', md: 'row' }} justifyContent="space-between" spacing={1.5}>
                        <Box>
                          <Typography variant="subtitle2">{truck.truckCode}</Typography>
                          <Typography variant="body2" color="text.secondary">
                            {truck.driverName || truck.driverEmail || 'No driver assigned'} | {truck.gpsDeviceId}
                          </Typography>
                        </Box>
                        <Stack direction="row" spacing={1} alignItems="center" flexWrap="wrap" useFlexGap>
                          <Chip size="small" color={statusChipColor(truck.status) as any} label={truck.status.replace('_', ' ')} />
                          <Chip
                            size="small"
                            label={
                              truck.currentLat !== null && truck.currentLng !== null
                                ? `${truck.currentLat.toFixed(4)}, ${truck.currentLng.toFixed(4)}`
                                : 'Awaiting position'
                            }
                          />
                        </Stack>
                      </Stack>
                    </Paper>
                  ))}
                </Stack>
              )}
            </Paper>
          </Stack>
        </Stack>
      )}

      <Dialog open={facilityDialogOpen} onClose={() => setFacilityDialogOpen(false)} fullWidth maxWidth="md">
        <DialogTitle>Set facility location</DialogTitle>
        <DialogContent sx={{ display: 'grid', gap: 2, mt: 1 }}>
          <TextField
            label="Facility name"
            value={facilityForm.name}
            onChange={(event) => setFacilityForm((current) => ({ ...current, name: event.target.value }))}
          />
          <WorldMapSelector
            value={selectedFacilityCoords}
            onChange={(coords) =>
              setFacilityForm((current) => ({
                ...current,
                lat: String(coords.lat),
                lng: String(coords.lng),
              }))
            }
            onClear={() =>
              setFacilityForm((current) => ({
                ...current,
                lat: '',
                lng: '',
              }))
            }
            title="Facility yard map"
            subtitle="Pin the factory or dispatch yard once. Truck departure and return alerts will use this saved location."
          />
          <TextField
            label="Departure radius (meters)"
            type="number"
            value={facilityForm.radiusMeters}
            onChange={(event) => setFacilityForm((current) => ({ ...current, radiusMeters: event.target.value }))}
          />
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 2 }}>
          <Button onClick={() => setFacilityDialogOpen(false)}>Cancel</Button>
          <Button variant="contained" onClick={() => void handleSaveFacility()} disabled={isSubmittingFacility}>
            {isSubmittingFacility ? 'Saving...' : 'Save facility'}
          </Button>
        </DialogActions>
      </Dialog>

      <Dialog open={truckDialogOpen} onClose={() => setTruckDialogOpen(false)} fullWidth maxWidth="sm">
        <DialogTitle>Register truck</DialogTitle>
        <DialogContent sx={{ display: 'grid', gap: 2, mt: 1 }}>
          <TextField
            label="Truck code"
            value={truckForm.truckCode}
            onChange={(event) => setTruckForm((current) => ({ ...current, truckCode: event.target.value }))}
          />
          <TextField
            label="Tracker device ID"
            value={truckForm.gpsDeviceId}
            onChange={(event) => setTruckForm((current) => ({ ...current, gpsDeviceId: event.target.value }))}
          />
          <TextField
            select
            label="Initial driver (optional)"
            value={truckForm.currentDriverId}
            onChange={(event) => setTruckForm((current) => ({ ...current, currentDriverId: event.target.value }))}
          >
            <MenuItem value="">No driver assigned</MenuItem>
            {drivers.map((driver) => (
              <MenuItem key={driver.id} value={driver.id}>
                {getDriverDisplayName(driver)}
              </MenuItem>
            ))}
          </TextField>
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 2 }}>
          <Button onClick={() => setTruckDialogOpen(false)}>Cancel</Button>
          <Button variant="contained" onClick={() => void handleCreateTruck()} disabled={isSubmittingTruck}>
            {isSubmittingTruck ? 'Saving...' : 'Register truck'}
          </Button>
        </DialogActions>
      </Dialog>

      <Dialog open={tripDialogOpen} onClose={() => setTripDialogOpen(false)} fullWidth maxWidth="md">
        <DialogTitle>Dispatch trip</DialogTitle>
        <DialogContent sx={{ display: 'grid', gap: 2, mt: 1 }}>
          <TextField
            label="Trip code"
            value={tripForm.tripCode}
            onChange={(event) => setTripForm((current) => ({ ...current, tripCode: event.target.value }))}
          />
          <TextField
            select
            label="Truck"
            value={tripForm.truckId}
            onChange={(event) => setTripForm((current) => ({ ...current, truckId: event.target.value }))}
          >
                {trucks.map((truck) => (
                  <MenuItem key={truck.id} value={truck.id}>
                    {truck.truckCode} | {truck.status}
                  </MenuItem>
                ))}
          </TextField>
          <TextField
            select
            label="Driver"
            value={tripForm.driverId}
            onChange={(event) => setTripForm((current) => ({ ...current, driverId: event.target.value }))}
          >
            {drivers.map((driver) => (
              <MenuItem key={driver.id} value={driver.id}>
                {getDriverDisplayName(driver)}
              </MenuItem>
            ))}
          </TextField>
          <TextField
            label="Destination name or site"
            value={tripForm.destination}
            onChange={(event) => setTripForm((current) => ({ ...current, destination: event.target.value }))}
          />
          <WorldMapSelector
            facility={facility}
            value={selectedDestinationCoords}
            onChange={(coords) =>
              setTripForm((current) => ({
                ...current,
                destination: current.destination.trim() ? current.destination : 'Pinned delivery destination',
                destinationLat: String(coords.lat),
                destinationLng: String(coords.lng),
              }))
            }
            onClear={() =>
              setTripForm((current) => ({
                ...current,
                destinationLat: '',
                destinationLng: '',
              }))
            }
          />
          <TextField
            label="Planned departure"
            type="datetime-local"
            value={tripForm.startTime}
            onChange={(event) => setTripForm((current) => ({ ...current, startTime: event.target.value }))}
            InputLabelProps={{ shrink: true }}
          />
        </DialogContent>
        <DialogActions sx={{ px: 3, pb: 2 }}>
          <Button onClick={() => setTripDialogOpen(false)}>Cancel</Button>
          <Button variant="contained" onClick={() => void handleCreateTrip()} disabled={isSubmittingTrip}>
            {isSubmittingTrip ? 'Dispatching...' : 'Dispatch trip'}
          </Button>
        </DialogActions>
      </Dialog>
    </Box>
  );
};

export default FleetTrackingPage;
