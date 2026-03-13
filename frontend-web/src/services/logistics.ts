import api from './api';

const parseNumber = (value: unknown) => {
  if (value === null || value === undefined || value === '') {
    return null;
  }

  const next = Number(value);
  return Number.isFinite(next) ? next : null;
};

const toIsoString = (value: unknown) => (typeof value === 'string' ? value : '');

export type FacilityConfig = {
  name: string;
  lat: number | null;
  lng: number | null;
  radiusMeters: number;
  isConfigured: boolean;
};

export type FleetTruck = {
  id: string;
  truckCode: string;
  gpsDeviceId: string;
  currentDriverId: string | null;
  currentLat: number | null;
  currentLng: number | null;
  status: string;
  createdAt: string;
  updatedAt: string;
  driverName: string | null;
  driverEmail: string | null;
};

export type FleetTrip = {
  id: string;
  tripCode: string;
  truckId: string;
  driverId: string | null;
  destination: string;
  destinationLat: number | null;
  destinationLng: number | null;
  status: string;
  startTime: string | null;
  endTime: string | null;
  createdBy: string | null;
  createdAt: string;
  updatedAt: string;
  truckCode: string | null;
  gpsDeviceId: string | null;
  currentLat: number | null;
  currentLng: number | null;
  truckStatus: string | null;
  truckUpdatedAt: string | null;
  driverName: string | null;
  driverEmail: string | null;
  batchIds: string[];
};

export type DriverDirectoryEntry = {
  id: string;
  email: string;
  firstName: string;
  lastName: string;
  phone: string | null;
};

export type GeofenceEvent = {
  id: string;
  tripId: string;
  truckId: string;
  eventType: string;
  latitude: number;
  longitude: number;
  recordedAt: string;
};

export type TripLocationPoint = {
  id: string;
  tripId: string;
  truckId: string;
  latitude: number;
  longitude: number;
  recordedAt: string;
};

export type CreateTruckPayload = {
  truckCode: string;
  gpsDeviceId: string;
  currentDriverId?: string;
};

export type CreateTripPayload = {
  tripCode: string;
  truckId: string;
  driverId: string;
  destination: string;
  destinationLat?: number;
  destinationLng?: number;
  startTime?: string;
};

export type UpdateFacilityConfigPayload = {
  name: string;
  lat: number;
  lng: number;
  radiusMeters: number;
};

const mapTruck = (record: any): FleetTruck => ({
  id: record.id,
  truckCode: record.truck_code ?? record.truckCode ?? '',
  gpsDeviceId: record.gps_device_id ?? record.gpsDeviceId ?? '',
  currentDriverId: record.current_driver_id ?? record.currentDriverId ?? null,
  currentLat: parseNumber(record.current_lat ?? record.currentLat),
  currentLng: parseNumber(record.current_lng ?? record.currentLng),
  status: record.status ?? 'idle',
  createdAt: toIsoString(record.created_at ?? record.createdAt),
  updatedAt: toIsoString(record.updated_at ?? record.updatedAt),
  driverName: record.driver_name ?? record.driverName ?? null,
  driverEmail: record.driver_email ?? record.driverEmail ?? null,
});

const mapTrip = (record: any): FleetTrip => ({
  id: record.id,
  tripCode: record.trip_code ?? record.tripCode ?? '',
  truckId: record.truck_id ?? record.truckId ?? '',
  driverId: record.driver_id ?? record.driverId ?? null,
  destination: record.destination ?? '',
  destinationLat: parseNumber(record.destination_lat ?? record.destinationLat),
  destinationLng: parseNumber(record.destination_lng ?? record.destinationLng),
  status: record.status ?? 'planned',
  startTime: record.start_time ?? record.startTime ?? null,
  endTime: record.end_time ?? record.endTime ?? null,
  createdBy: record.created_by ?? record.createdBy ?? null,
  createdAt: toIsoString(record.created_at ?? record.createdAt),
  updatedAt: toIsoString(record.updated_at ?? record.updatedAt),
  truckCode: record.truck_code ?? record.truckCode ?? null,
  gpsDeviceId: record.gps_device_id ?? record.gpsDeviceId ?? null,
  currentLat: parseNumber(record.current_lat ?? record.currentLat),
  currentLng: parseNumber(record.current_lng ?? record.currentLng),
  truckStatus: record.truck_status ?? record.truckStatus ?? null,
  truckUpdatedAt: record.truck_updated_at ?? record.truckUpdatedAt ?? null,
  driverName: record.driver_name ?? record.driverName ?? null,
  driverEmail: record.driver_email ?? record.driverEmail ?? null,
  batchIds: Array.isArray(record.batch_ids ?? record.batchIds)
    ? (record.batch_ids ?? record.batchIds).filter(Boolean)
    : [],
});

const mapDriver = (record: any): DriverDirectoryEntry => ({
  id: record.id,
  email: record.email ?? '',
  firstName: record.first_name ?? record.firstName ?? '',
  lastName: record.last_name ?? record.lastName ?? '',
  phone: record.phone ?? null,
});

export const normalizeGeofenceEvent = (record: any): GeofenceEvent => ({
  id: record.id,
  tripId: record.trip_id ?? record.tripId ?? '',
  truckId: record.truck_id ?? record.truckId ?? '',
  eventType: record.event_type ?? record.eventType ?? '',
  latitude: Number(record.latitude),
  longitude: Number(record.longitude),
  recordedAt: toIsoString(record.recorded_at ?? record.recordedAt),
});

export const normalizeTripLocationPoint = (record: any): TripLocationPoint => ({
  id: record.id,
  tripId: record.trip_id ?? record.tripId ?? '',
  truckId: record.truck_id ?? record.truckId ?? '',
  latitude: Number(record.latitude),
  longitude: Number(record.longitude),
  recordedAt: toIsoString(record.recorded_at ?? record.recordedAt),
});

export const getDriverDisplayName = (driver: Pick<DriverDirectoryEntry, 'firstName' | 'lastName' | 'email'>) => {
  const fullName = [driver.firstName, driver.lastName].filter(Boolean).join(' ').trim();
  return fullName || driver.email;
};

export const distanceMeters = (lat1: number, lng1: number, lat2: number, lng2: number) => {
  const toRadians = (value: number) => (value * Math.PI) / 180;
  const earthRadius = 6371000;
  const dLat = toRadians(lat2 - lat1);
  const dLng = toRadians(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRadians(lat1)) * Math.cos(toRadians(lat2)) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return earthRadius * c;
};

export const fetchFleetTrucks = async () => {
  const response = await api.get('/logistics/trucks');
  return (response.data || []).map(mapTruck) as FleetTruck[];
};

export const fetchFleetTrips = async () => {
  const response = await api.get('/logistics/trips');
  return (response.data || []).map(mapTrip) as FleetTrip[];
};

export const fetchFleetDrivers = async () => {
  const response = await api.get('/logistics/drivers');
  return (response.data || []).map(mapDriver) as DriverDirectoryEntry[];
};

export const fetchFacilityConfig = async () => {
  const response = await api.get('/logistics/facility-config');
  const data = response.data || {};

  return {
    name: data.name || 'Main Dispatch Hub',
    lat: parseNumber(data.lat),
    lng: parseNumber(data.lng),
    radiusMeters: Number(data.radiusMeters || 0),
    isConfigured: Boolean(data.isConfigured),
  } as FacilityConfig;
};

export const updateFacilityConfig = async (payload: UpdateFacilityConfigPayload) => {
  const response = await api.put('/logistics/facility-config', payload);
  const data = response.data || {};

  return {
    name: data.name || payload.name,
    lat: parseNumber(data.lat),
    lng: parseNumber(data.lng),
    radiusMeters: Number(data.radiusMeters || payload.radiusMeters),
    isConfigured: Boolean(data.isConfigured),
  } as FacilityConfig;
};

export const fetchTripEvents = async (tripId: string) => {
  const response = await api.get(`/logistics/trips/${tripId}/geofence-events`);
  return (response.data || []).map(normalizeGeofenceEvent) as GeofenceEvent[];
};

export const fetchTripLocationHistory = async (tripId: string, limit = 120) => {
  const response = await api.get(`/logistics/trips/${tripId}/locations`, {
    params: { limit },
  });
  return (response.data || []).map(normalizeTripLocationPoint) as TripLocationPoint[];
};

export const createFleetTruck = async (payload: CreateTruckPayload) => {
  const response = await api.post('/logistics/trucks', payload);
  return mapTruck(response.data);
};

export const createFleetTrip = async (payload: CreateTripPayload) => {
  const response = await api.post('/logistics/trips', payload);
  return mapTrip(response.data);
};

export const updateTripLocation = async (tripId: string, lat: number, lng: number) => {
  const response = await api.put(`/logistics/trips/${tripId}/location`, { lat, lng });
  return {
    ...response.data,
    locationPoint: response.data?.locationPoint ? normalizeTripLocationPoint(response.data.locationPoint) : null,
    geofenceEvent: response.data?.geofenceEvent ? normalizeGeofenceEvent(response.data.geofenceEvent) : null,
  };
};

export const updateTripStatus = async (tripId: string, status: FleetTrip['status']) => {
  const response = await api.put(`/logistics/trips/${tripId}/status`, { status });
  return mapTrip(response.data);
};
