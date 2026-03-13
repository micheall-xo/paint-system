import { Router } from 'express';
import { z } from 'zod';
import { authenticate, requireRole } from '../middleware/auth.middleware';
import { pool } from '../config/database';
import { createError } from '../middleware/error.middleware';
import ledgerService from '../services/ledger.service';
import notificationService from '../services/notification.service';
import realtimeService from '../services/realtime.service';

const router = Router();

router.use(authenticate);

const toRadians = (value: number) => (value * Math.PI) / 180;

const distanceMeters = (lat1: number, lng1: number, lat2: number, lng2: number) => {
  const earthRadius = 6371000;
  const dLat = toRadians(lat2 - lat1);
  const dLng = toRadians(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRadians(lat1)) * Math.cos(toRadians(lat2)) *
      Math.sin(dLng / 2) * Math.sin(dLng / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return earthRadius * c;
};

const getEnvFacilityConfig = () => {
  const lat = process.env.FACILITY_LAT ? Number(process.env.FACILITY_LAT) : null;
  const lng = process.env.FACILITY_LNG ? Number(process.env.FACILITY_LNG) : null;
  const radiusMeters = Number(process.env.FACILITY_RADIUS_METERS || process.env.GEOFENCE_RADIUS_METERS || 300);

  return {
    name: process.env.FACILITY_NAME || 'Main Dispatch Hub',
    lat: Number.isFinite(lat) ? lat : null,
    lng: Number.isFinite(lng) ? lng : null,
    radiusMeters,
    isConfigured: Number.isFinite(lat) && Number.isFinite(lng),
  };
};

const getFacilityConfig = async () => {
  const storedConfigResult = await pool.query(
    `SELECT name, lat, lng, radius_meters
     FROM fleet_facility_settings
     WHERE singleton = TRUE
     LIMIT 1`
  );

  const storedConfig = storedConfigResult.rows[0];
  if (!storedConfig) {
    return getEnvFacilityConfig();
  }

  const lat = storedConfig.lat !== null ? Number(storedConfig.lat) : null;
  const lng = storedConfig.lng !== null ? Number(storedConfig.lng) : null;

  return {
    name: storedConfig.name || 'Main Dispatch Hub',
    lat: Number.isFinite(lat) ? lat : null,
    lng: Number.isFinite(lng) ? lng : null,
    radiusMeters: Number(storedConfig.radius_meters || 300),
    isConfigured: Number.isFinite(lat) && Number.isFinite(lng),
  };
};

const getDestinationRadiusMeters = () =>
  Number(process.env.DESTINATION_RADIUS_METERS || process.env.GEOFENCE_RADIUS_METERS || 200);

const getMonitoringPortalRoute = (role: string) => {
  if (role === 'admin') {
    return '/admin/fleet';
  }

  if (role === 'manager') {
    return '/manager/fleet';
  }

  if (role === 'driver') {
    return '/driver/tracking';
  }

  return '/login';
};

const getMonitoringUserIds = async () => {
  const result = await pool.query<{ id: string }>(
    `SELECT id
     FROM users
     WHERE role IN ('admin', 'manager')
       AND is_active = true`
  );

  return result.rows.map((row) => row.id);
};

const getMonitoringUsers = async () => {
  const result = await pool.query<{ id: string; role: string }>(
    `SELECT id, role
     FROM users
     WHERE role IN ('admin', 'manager')
       AND is_active = true`
  );

  return result.rows;
};

const getTripRecord = async (tripId: string) => {
  const result = await pool.query(
    `SELECT ft.*,
            tr.truck_code,
            tr.gps_device_id,
            tr.current_lat,
            tr.current_lng,
            tr.status AS truck_status,
            tr.updated_at AS truck_updated_at,
            tr.current_driver_id,
            u.first_name || ' ' || u.last_name AS driver_name,
            u.email AS driver_email
     FROM fleet_trips ft
     JOIN fleet_trucks tr ON tr.id = ft.truck_id
     LEFT JOIN users u ON u.id = ft.driver_id
     WHERE ft.id = $1
     LIMIT 1`,
    [tripId]
  );

  return result.rows[0] || null;
};

const ensureTripAccess = async (tripId: string, user: { userId: string; role: string }) => {
  const trip = await getTripRecord(tripId);
  if (!trip) {
    throw createError('Trip not found', 404);
  }

  if (user.role === 'driver' && trip.driver_id !== user.userId) {
    throw createError('You do not have access to this trip', 403);
  }

  return trip;
};

const emitFleetLocationUpdate = async (trip: any, payload: Record<string, unknown>) => {
  const monitoringUserIds = await getMonitoringUserIds();

  realtimeService.emitToUsers(
    [...monitoringUserIds, trip.driver_id].filter(Boolean),
    'fleet.location',
    {
      tripId: trip.id,
      truckId: trip.truck_id,
      truckCode: trip.truck_code,
      driverId: trip.driver_id,
      destination: trip.destination,
      ...payload,
    }
  );
};

const emitFleetEvent = async (trip: any, payload: Record<string, unknown>) => {
  const monitoringUserIds = await getMonitoringUserIds();

  realtimeService.emitToUsers(
    [...monitoringUserIds, trip.driver_id].filter(Boolean),
    'fleet.event',
    {
      tripId: trip.id,
      truckId: trip.truck_id,
      truckCode: trip.truck_code,
      driverId: trip.driver_id,
      destination: trip.destination,
      ...payload,
    }
  );
};

const notifyMonitoringUsers = async (
  title: string,
  message: string,
  trip: any,
  createdBy: string,
  eventType: string
) => {
  const monitoringUsers = await getMonitoringUsers();

  await notificationService.createNotifications(
    monitoringUsers.map((user) => ({
      userId: user.id,
      title,
      message,
      category: 'delivery' as const,
      route: `${getMonitoringPortalRoute(user.role)}?trip=${trip.id}`,
      sourceType: 'fleet_trip',
      sourceId: trip.id,
      metadata: {
        tripId: trip.id,
        truckId: trip.truck_id,
        eventType,
      },
      createdBy,
    }))
  );
};

router.post('/trucks', requireRole('admin', 'manager'), async (req, res, next) => {
  try {
    const schema = z.object({
      truckCode: z.string().min(1),
      gpsDeviceId: z.string().min(1),
      currentDriverId: z.string().uuid().optional(),
    });
    const data = schema.parse(req.body);

    const result = await pool.query(
      `INSERT INTO fleet_trucks (truck_code, gps_device_id, current_driver_id)
       VALUES ($1, $2, $3)
       RETURNING *`,
      [data.truckCode, data.gpsDeviceId, data.currentDriverId || null]
    );

    await ledgerService.createTransaction(
      'truck_created',
      'fleet_trucks',
      result.rows[0].id,
      { truckCode: data.truckCode, gpsDeviceId: data.gpsDeviceId },
      (req as any).user.userId
    );

    res.status(201).json(result.rows[0]);
  } catch (error) {
    if (error instanceof z.ZodError) {
      return next(createError(error.errors[0].message, 400));
    }
    next(error);
  }
});

router.get('/trucks', requireRole('admin', 'manager', 'driver'), async (req, res, next) => {
  try {
    const user = (req as any).user;
    const params: string[] = [];
    const where = user.role === 'driver' ? 'WHERE t.current_driver_id = $1' : '';
    if (user.role === 'driver') {
      params.push(user.userId);
    }

    const result = await pool.query(
      `SELECT t.*, u.first_name || ' ' || u.last_name AS driver_name, u.email AS driver_email
       FROM fleet_trucks t
       LEFT JOIN users u ON u.id = t.current_driver_id
       ${where}
       ORDER BY t.created_at DESC`
      ,
      params
    );
    res.json(result.rows);
  } catch (error) {
    next(error);
  }
});

router.get('/drivers', requireRole('admin', 'manager'), async (req, res, next) => {
  try {
    const result = await pool.query(
      `SELECT id, email, first_name, last_name, phone
       FROM users
       WHERE role = 'driver'
         AND is_active = true
       ORDER BY first_name, last_name`
    );

    res.json(result.rows);
  } catch (error) {
    next(error);
  }
});

router.get('/facility-config', requireRole('admin', 'manager', 'driver'), async (req, res, next) => {
  try {
    res.json(await getFacilityConfig());
  } catch (error) {
    next(error);
  }
});

router.put('/facility-config', requireRole('admin', 'manager'), async (req: any, res, next) => {
  try {
    const schema = z.object({
      name: z.string().min(1).max(160),
      lat: z.number().min(-90).max(90),
      lng: z.number().min(-180).max(180),
      radiusMeters: z.number().int().min(10).max(50000).default(300),
    });
    const data = schema.parse(req.body);

    await pool.query(
      `INSERT INTO fleet_facility_settings (singleton, name, lat, lng, radius_meters, updated_by, updated_at)
       VALUES (TRUE, $1, $2, $3, $4, $5, NOW())
       ON CONFLICT (singleton) DO UPDATE
       SET name = EXCLUDED.name,
           lat = EXCLUDED.lat,
           lng = EXCLUDED.lng,
           radius_meters = EXCLUDED.radius_meters,
           updated_by = EXCLUDED.updated_by,
           updated_at = NOW()`,
      [data.name, data.lat, data.lng, data.radiusMeters, req.user.userId]
    );

    res.json({
      name: data.name,
      lat: data.lat,
      lng: data.lng,
      radiusMeters: data.radiusMeters,
      isConfigured: true,
    });
  } catch (error) {
    if (error instanceof z.ZodError) {
      return next(createError(error.errors[0].message, 400));
    }
    next(error);
  }
});

router.post('/trips', requireRole('admin', 'manager'), async (req: any, res, next) => {
  try {
    const schema = z.object({
      tripCode: z.string().min(1),
      truckId: z.string().uuid(),
      driverId: z.string().uuid(),
      destination: z.string().min(1),
      destinationLat: z.number().optional(),
      destinationLng: z.number().optional(),
      batchIds: z.array(z.string().uuid()).optional(),
      startTime: z.string().datetime().optional(),
    });
    const data = schema.parse(req.body);

    const tripResult = await pool.query(
      `INSERT INTO fleet_trips
       (trip_code, truck_id, driver_id, destination, destination_lat, destination_lng, status, start_time, created_by)
       VALUES ($1, $2, $3, $4, $5, $6, 'assigned', $7, $8)
       RETURNING *`,
      [
        data.tripCode,
        data.truckId,
        data.driverId,
        data.destination,
        data.destinationLat || null,
        data.destinationLng || null,
        data.startTime || new Date().toISOString(),
        req.user.userId,
      ]
    );

    await pool.query(
      `UPDATE fleet_trucks
       SET current_driver_id = $1, status = 'assigned', updated_at = NOW()
       WHERE id = $2`,
      [data.driverId, data.truckId]
    );

    if (data.batchIds && data.batchIds.length > 0) {
      for (const batchId of data.batchIds) {
        await pool.query(
          `INSERT INTO trip_batches (trip_id, batch_id)
           VALUES ($1, $2)
           ON CONFLICT (trip_id, batch_id) DO NOTHING`,
          [tripResult.rows[0].id, batchId]
        );
      }
    }

    await ledgerService.createTransaction(
      'trip_created',
      'fleet_trips',
      tripResult.rows[0].id,
      { tripCode: data.tripCode, truckId: data.truckId, driverId: data.driverId, batchIds: data.batchIds || [] },
      req.user.userId
    );

    await notificationService.createNotification({
      userId: data.driverId,
      title: 'New delivery trip assigned',
      message: `Trip ${data.tripCode} is ready for ${data.destination}.`,
      category: 'delivery',
      route: `/driver/tracking?trip=${tripResult.rows[0].id}`,
      sourceType: 'fleet_trip',
      sourceId: tripResult.rows[0].id,
      metadata: {
        truckId: data.truckId,
        destination: data.destination,
      },
      createdBy: req.user.userId,
    });

    await emitFleetEvent(
      {
        ...tripResult.rows[0],
        truck_code: null,
        driver_id: data.driverId,
        truck_id: data.truckId,
        destination: data.destination,
      },
      {
        type: 'trip.created',
        message: `Trip ${data.tripCode} assigned to driver`,
      }
    );

    res.status(201).json(tripResult.rows[0]);
  } catch (error) {
    if (error instanceof z.ZodError) {
      return next(createError(error.errors[0].message, 400));
    }
    next(error);
  }
});

router.get('/trips', requireRole('admin', 'manager', 'driver'), async (req: any, res, next) => {
  try {
    const role = req.user.role;
    const queryParams: any[] = [];
    let where = '';
    if (role === 'driver') {
      where = 'WHERE ft.driver_id = $1';
      queryParams.push(req.user.userId);
    }

    const result = await pool.query(
      `SELECT ft.*, tr.truck_code, tr.gps_device_id,
              tr.current_lat, tr.current_lng,
              tr.status AS truck_status,
              tr.updated_at AS truck_updated_at,
              u.first_name || ' ' || u.last_name AS driver_name,
              u.email AS driver_email,
              ARRAY_REMOVE(ARRAY_AGG(tb.batch_id), NULL) AS batch_ids
       FROM fleet_trips ft
       JOIN fleet_trucks tr ON tr.id = ft.truck_id
       LEFT JOIN users u ON u.id = ft.driver_id
       LEFT JOIN trip_batches tb ON tb.trip_id = ft.id
       ${where}
       GROUP BY ft.id, tr.truck_code, tr.gps_device_id, tr.current_lat, tr.current_lng, tr.status, tr.updated_at, u.first_name, u.last_name, u.email
       ORDER BY ft.created_at DESC`,
      queryParams
    );

    res.json(result.rows);
  } catch (error) {
    next(error);
  }
});

router.put('/trips/:id/location', requireRole('admin', 'manager', 'driver'), async (req: any, res, next) => {
  try {
    const schema = z.object({
      lat: z.number(),
      lng: z.number(),
    });
    const data = schema.parse(req.body);
    const trip = await ensureTripAccess(req.params.id, req.user);
    const facility = await getFacilityConfig();

    await pool.query(
      `UPDATE fleet_trucks
       SET current_lat = $1, current_lng = $2, status = 'in_transit', updated_at = NOW()
       WHERE id = $3`,
      [data.lat, data.lng, trip.truck_id]
    );

    await pool.query(
      `UPDATE fleet_trips
       SET status = CASE WHEN status IN ('planned', 'assigned') THEN 'en_route' ELSE status END,
           updated_at = NOW()
       WHERE id = $1`,
      [req.params.id]
    );

    const locationPoint = await pool.query(
      `INSERT INTO trip_location_points (trip_id, truck_id, latitude, longitude)
       VALUES ($1, $2, $3, $4)
       RETURNING *`,
      [req.params.id, trip.truck_id, data.lat, data.lng]
    );

    let geofenceEvent: any = null;
    if (facility.isConfigured && facility.lat !== null && facility.lng !== null) {
      const facilityDistance = distanceMeters(
        Number(data.lat),
        Number(data.lng),
        facility.lat,
        facility.lng
      );
      const insideFacility = facilityDistance <= facility.radiusMeters;

      const lastFacilityEventResult = await pool.query(
        `SELECT event_type
         FROM geofence_events
         WHERE trip_id = $1
           AND event_type IN ('left_facility', 'returned_to_facility')
         ORDER BY recorded_at DESC
         LIMIT 1`,
        [req.params.id]
      );
      const lastFacilityEventType = lastFacilityEventResult.rows[0]?.event_type;

      if (!insideFacility && lastFacilityEventType !== 'left_facility') {
        geofenceEvent = await pool.query(
          `INSERT INTO geofence_events (trip_id, truck_id, event_type, latitude, longitude)
           VALUES ($1, $2, 'left_facility', $3, $4)
           RETURNING *`,
          [req.params.id, trip.truck_id, data.lat, data.lng]
        );
      } else if (insideFacility && lastFacilityEventType === 'left_facility') {
        geofenceEvent = await pool.query(
          `INSERT INTO geofence_events (trip_id, truck_id, event_type, latitude, longitude)
           VALUES ($1, $2, 'returned_to_facility', $3, $4)
           RETURNING *`,
          [req.params.id, trip.truck_id, data.lat, data.lng]
        );
      }
    } else {
      const fallbackDepartureEvent = await pool.query(
        `SELECT id
         FROM geofence_events
         WHERE trip_id = $1
           AND event_type = 'left_facility'
         LIMIT 1`,
        [req.params.id]
      );

      if (fallbackDepartureEvent.rows.length === 0 && ['planned', 'assigned'].includes(String(trip.status))) {
        geofenceEvent = await pool.query(
          `INSERT INTO geofence_events (trip_id, truck_id, event_type, latitude, longitude)
           VALUES ($1, $2, 'left_facility', $3, $4)
           RETURNING *`,
          [req.params.id, trip.truck_id, data.lat, data.lng]
        );
      }
    }

    if (trip.destination_lat !== null && trip.destination_lng !== null) {
      const distance = distanceMeters(
        Number(data.lat),
        Number(data.lng),
        Number(trip.destination_lat),
        Number(trip.destination_lng)
      );
      const insideDestination = distance <= getDestinationRadiusMeters();

      const lastEventResult = await pool.query(
        `SELECT event_type
         FROM geofence_events
         WHERE trip_id = $1
           AND event_type IN ('entered_destination', 'left_destination')
         ORDER BY recorded_at DESC
         LIMIT 1`,
        [req.params.id]
      );
      const lastEventType = lastEventResult.rows[0]?.event_type;

      if (insideDestination && lastEventType !== 'entered_destination') {
        geofenceEvent = await pool.query(
          `INSERT INTO geofence_events (trip_id, truck_id, event_type, latitude, longitude)
           VALUES ($1, $2, 'entered_destination', $3, $4)
           RETURNING *`,
          [req.params.id, trip.truck_id, data.lat, data.lng]
        );

        await pool.query(
          `UPDATE fleet_trips SET status = 'arrived', updated_at = NOW() WHERE id = $1`,
          [req.params.id]
        );
        await pool.query(
          `UPDATE fleet_trucks SET status = 'arrived', updated_at = NOW() WHERE id = $1`,
          [trip.truck_id]
        );
      } else if (!insideDestination && lastEventType === 'entered_destination') {
        geofenceEvent = await pool.query(
          `INSERT INTO geofence_events (trip_id, truck_id, event_type, latitude, longitude)
           VALUES ($1, $2, 'left_destination', $3, $4)
           RETURNING *`,
          [req.params.id, trip.truck_id, data.lat, data.lng]
        );
      }
    }

    await ledgerService.createTransaction(
      'trip_location_update',
      'fleet_trips',
      req.params.id,
      { lat: data.lat, lng: data.lng, geofenceEvent: geofenceEvent?.rows?.[0]?.event_type || null },
      req.user.userId
    );

    if (geofenceEvent?.rows?.[0]?.event_type === 'left_facility') {
      await notifyMonitoringUsers(
        `Truck ${trip.truck_code} left the facility`,
        `Trip ${trip.trip_code} is now on the road to ${trip.destination}.`,
        trip,
        req.user.userId,
        'left_facility'
      );
    }

    if (geofenceEvent?.rows?.[0]?.event_type === 'entered_destination') {
      await notifyMonitoringUsers(
        `Truck ${trip.truck_code} reached the destination`,
        `Trip ${trip.trip_code} arrived at ${trip.destination}.`,
        trip,
        req.user.userId,
        'entered_destination'
      );
    }

    await emitFleetLocationUpdate(trip, {
      lat: data.lat,
      lng: data.lng,
      status: geofenceEvent?.rows?.[0]?.event_type === 'entered_destination' ? 'arrived' : 'en_route',
      locationPoint: locationPoint.rows[0],
      geofenceEvent: geofenceEvent?.rows?.[0] || null,
    });

    if (geofenceEvent?.rows?.[0]) {
      await emitFleetEvent(trip, {
        type: geofenceEvent.rows[0].event_type,
        geofenceEvent: geofenceEvent.rows[0],
      });
    }

    res.json({
      success: true,
      locationPoint: locationPoint.rows[0],
      geofenceEvent: geofenceEvent?.rows?.[0] || null,
    });
  } catch (error) {
    if (error instanceof z.ZodError) {
      return next(createError(error.errors[0].message, 400));
    }
    next(error);
  }
});

router.get('/trips/:id/locations', requireRole('admin', 'manager', 'driver'), async (req, res, next) => {
  try {
    await ensureTripAccess(req.params.id, (req as any).user);

    const limit = Math.min(Math.max(Number(req.query.limit || 120), 1), 500);
    const result = await pool.query(
      `SELECT *
       FROM trip_location_points
       WHERE trip_id = $1
       ORDER BY recorded_at DESC
       LIMIT $2`,
      [req.params.id, limit]
    );

    res.json(result.rows.reverse());
  } catch (error) {
    next(error);
  }
});

router.put('/trips/:id/status', requireRole('admin', 'manager', 'driver'), async (req: any, res, next) => {
  try {
    const schema = z.object({
      status: z.enum(['planned', 'assigned', 'en_route', 'arrived', 'completed', 'cancelled']),
    });
    const data = schema.parse(req.body);
    const existingTrip = await ensureTripAccess(req.params.id, req.user);

    const result = await pool.query(
      `UPDATE fleet_trips
       SET status = $1,
           end_time = CASE WHEN $1 IN ('completed', 'cancelled') THEN NOW() ELSE end_time END,
           updated_at = NOW()
       WHERE id = $2
       RETURNING *`,
      [data.status, req.params.id]
    );
    if (result.rows.length === 0) {
      return next(createError('Trip not found', 404));
    }

    if (['completed', 'cancelled'].includes(data.status)) {
      await pool.query(
        `UPDATE fleet_trucks
         SET status = 'idle',
             current_driver_id = NULL,
             updated_at = NOW()
         WHERE id = $1`,
        [existingTrip.truck_id]
      );
    }

    await ledgerService.createTransaction(
      'trip_status_update',
      'fleet_trips',
      req.params.id,
      { status: data.status },
      req.user.userId
    );

    if (data.status === 'completed') {
      await notifyMonitoringUsers(
        `Trip ${existingTrip.trip_code} completed`,
        `${existingTrip.driver_name || existingTrip.driver_email || 'Driver'} completed delivery to ${existingTrip.destination}.`,
        existingTrip,
        req.user.userId,
        'completed'
      );
    }

    if (data.status === 'cancelled') {
      await notifyMonitoringUsers(
        `Trip ${existingTrip.trip_code} cancelled`,
        `${existingTrip.driver_name || existingTrip.driver_email || 'Driver'} cancelled delivery to ${existingTrip.destination}.`,
        existingTrip,
        req.user.userId,
        'cancelled'
      );
    }

    await emitFleetEvent(existingTrip, {
      type: 'trip.status',
      status: data.status,
      message:
        data.status === 'completed'
          ? `Trip ${existingTrip.trip_code} completed`
          : data.status === 'cancelled'
            ? `Trip ${existingTrip.trip_code} cancelled`
            : `Trip ${existingTrip.trip_code} status updated to ${data.status}`,
    });

    res.json(result.rows[0]);
  } catch (error) {
    if (error instanceof z.ZodError) {
      return next(createError(error.errors[0].message, 400));
    }
    next(error);
  }
});

router.get('/trips/:id/geofence-events', requireRole('admin', 'manager', 'driver'), async (req, res, next) => {
  try {
    await ensureTripAccess(req.params.id, (req as any).user);

    const result = await pool.query(
      `SELECT *
       FROM geofence_events
       WHERE trip_id = $1
       ORDER BY recorded_at DESC`,
      [req.params.id]
    );
    res.json(result.rows);
  } catch (error) {
    next(error);
  }
});

export default router;
