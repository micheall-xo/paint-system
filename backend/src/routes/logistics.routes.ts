import { Router } from 'express';
import { z } from 'zod';
import { authenticate, requireRole } from '../middleware/auth.middleware';
import { pool } from '../config/database';
import { createError } from '../middleware/error.middleware';
import ledgerService from '../services/ledger.service';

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
    const result = await pool.query(
      `SELECT t.*, u.first_name || ' ' || u.last_name AS driver_name
       FROM fleet_trucks t
       LEFT JOIN users u ON u.id = t.current_driver_id
       ORDER BY t.created_at DESC`
    );
    res.json(result.rows);
  } catch (error) {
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
              u.first_name || ' ' || u.last_name AS driver_name,
              ARRAY_REMOVE(ARRAY_AGG(tb.batch_id), NULL) AS batch_ids
       FROM fleet_trips ft
       JOIN fleet_trucks tr ON tr.id = ft.truck_id
       LEFT JOIN users u ON u.id = ft.driver_id
       LEFT JOIN trip_batches tb ON tb.trip_id = ft.id
       ${where}
       GROUP BY ft.id, tr.truck_code, tr.gps_device_id, u.first_name, u.last_name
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
    const geofenceRadius = Number(process.env.GEOFENCE_RADIUS_METERS || 300);

    const tripResult = await pool.query(
      `SELECT ft.*, tr.id AS truck_id
       FROM fleet_trips ft
       JOIN fleet_trucks tr ON tr.id = ft.truck_id
       WHERE ft.id = $1
       LIMIT 1`,
      [req.params.id]
    );
    if (tripResult.rows.length === 0) {
      return next(createError('Trip not found', 404));
    }
    const trip = tripResult.rows[0];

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

    let geofenceEvent: any = null;
    if (trip.destination_lat !== null && trip.destination_lng !== null) {
      const distance = distanceMeters(
        Number(data.lat),
        Number(data.lng),
        Number(trip.destination_lat),
        Number(trip.destination_lng)
      );
      const insideDestination = distance <= geofenceRadius;

      const lastEventResult = await pool.query(
        `SELECT event_type
         FROM geofence_events
         WHERE trip_id = $1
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

    res.json({
      success: true,
      geofenceEvent: geofenceEvent?.rows?.[0] || null,
    });
  } catch (error) {
    if (error instanceof z.ZodError) {
      return next(createError(error.errors[0].message, 400));
    }
    next(error);
  }
});

router.put('/trips/:id/status', requireRole('admin', 'manager', 'driver'), async (req: any, res, next) => {
  try {
    const schema = z.object({
      status: z.enum(['planned', 'assigned', 'en_route', 'arrived', 'completed', 'cancelled']),
    });
    const data = schema.parse(req.body);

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

    await ledgerService.createTransaction(
      'trip_status_update',
      'fleet_trips',
      req.params.id,
      { status: data.status },
      req.user.userId
    );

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
