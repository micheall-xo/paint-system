import { pool } from './database';
import { logger } from '../utils/logger';

const run = async (sql: string) => {
  await pool.query(sql);
};

export const ensureSchemaCompatibility = async (): Promise<void> => {
  try {
    await run(`CREATE EXTENSION IF NOT EXISTS pgcrypto`);

    await run(`
      CREATE TABLE IF NOT EXISTS audit_logs (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        user_id UUID REFERENCES users(id) ON DELETE SET NULL,
        action TEXT NOT NULL,
        resource_type TEXT NOT NULL,
        resource_id UUID,
        details JSONB,
        ip_address TEXT,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `);
    await run(`ALTER TABLE audit_logs ADD COLUMN IF NOT EXISTS user_id UUID REFERENCES users(id) ON DELETE SET NULL`);
    await run(`ALTER TABLE audit_logs ADD COLUMN IF NOT EXISTS action TEXT NOT NULL DEFAULT 'legacy_action'`);
    await run(`ALTER TABLE audit_logs ADD COLUMN IF NOT EXISTS resource_type TEXT NOT NULL DEFAULT 'legacy_resource'`);
    await run(`ALTER TABLE audit_logs ADD COLUMN IF NOT EXISTS resource_id UUID`);
    await run(`ALTER TABLE audit_logs ADD COLUMN IF NOT EXISTS details JSONB`);
    await run(`ALTER TABLE audit_logs ADD COLUMN IF NOT EXISTS ip_address TEXT`);
    await run(`ALTER TABLE audit_logs ADD COLUMN IF NOT EXISTS created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()`);
    await run(`CREATE INDEX IF NOT EXISTS idx_audit_user ON audit_logs(user_id)`);

    await run(`
      CREATE TABLE IF NOT EXISTS transaction_ledger (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        block_number INTEGER NOT NULL,
        transaction_hash TEXT NOT NULL UNIQUE,
        previous_hash TEXT,
        transaction_type TEXT,
        entity_type TEXT NOT NULL,
        entity_id UUID NOT NULL,
        data_hash TEXT,
        action TEXT NOT NULL,
        data JSONB,
        created_by UUID REFERENCES users(id) ON DELETE SET NULL,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `);
    await run(`ALTER TABLE transaction_ledger ADD COLUMN IF NOT EXISTS block_number INTEGER NOT NULL DEFAULT 0`);
    await run(`ALTER TABLE transaction_ledger ADD COLUMN IF NOT EXISTS transaction_hash TEXT`);
    await run(`ALTER TABLE transaction_ledger ADD COLUMN IF NOT EXISTS previous_hash TEXT`);
    await run(`ALTER TABLE transaction_ledger ADD COLUMN IF NOT EXISTS transaction_type TEXT`);
    await run(`ALTER TABLE transaction_ledger ADD COLUMN IF NOT EXISTS entity_type TEXT NOT NULL DEFAULT 'legacy_entity'`);
    await run(`ALTER TABLE transaction_ledger ADD COLUMN IF NOT EXISTS entity_id UUID`);
    await run(`ALTER TABLE transaction_ledger ADD COLUMN IF NOT EXISTS data_hash TEXT`);
    await run(`ALTER TABLE transaction_ledger ADD COLUMN IF NOT EXISTS action TEXT NOT NULL DEFAULT 'legacy_action'`);
    await run(`ALTER TABLE transaction_ledger ADD COLUMN IF NOT EXISTS data JSONB`);
    await run(`ALTER TABLE transaction_ledger ADD COLUMN IF NOT EXISTS created_by UUID REFERENCES users(id) ON DELETE SET NULL`);
    await run(`ALTER TABLE transaction_ledger ADD COLUMN IF NOT EXISTS created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()`);
    await run(`
      UPDATE transaction_ledger
      SET block_number = ranked.block_number
      FROM (
        SELECT id, ROW_NUMBER() OVER (ORDER BY created_at, id) AS block_number
        FROM transaction_ledger
      ) AS ranked
      WHERE transaction_ledger.id = ranked.id
        AND (transaction_ledger.block_number IS NULL OR transaction_ledger.block_number = 0)
    `);
    await run(`CREATE UNIQUE INDEX IF NOT EXISTS idx_transaction_ledger_hash ON transaction_ledger(transaction_hash)`);
    await run(`CREATE INDEX IF NOT EXISTS idx_ledger_entity ON transaction_ledger(entity_type, entity_id)`);

    await run(`ALTER TABLE users ADD COLUMN IF NOT EXISTS rfid_tag_uid TEXT`);
    await run(`ALTER TABLE users ADD COLUMN IF NOT EXISTS shift_start TIME`);
    await run(`ALTER TABLE users ADD COLUMN IF NOT EXISTS shift_end TIME`);
    await run(`ALTER TABLE users ADD COLUMN IF NOT EXISTS default_gate TEXT`);
    await run(`CREATE INDEX IF NOT EXISTS idx_users_rfid_uid ON users(rfid_tag_uid)`);
    await run(`
      DO $$
      BEGIN
        IF EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'users_role_check') THEN
          ALTER TABLE users DROP CONSTRAINT users_role_check;
        END IF;
      END $$;
    `);
    await run(`
      ALTER TABLE users
      ADD CONSTRAINT users_role_check
      CHECK (role IN ('admin','manager','worker','customer','driver','technician','qc_technician'))
    `);

    await run(`
      CREATE TABLE IF NOT EXISTS attendance_logs (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        rfid_tag_uid TEXT,
        clock_in TIMESTAMPTZ,
        clock_out TIMESTAMPTZ,
        gate_location TEXT NOT NULL,
        late_flag BOOLEAN NOT NULL DEFAULT false,
        worked_minutes INTEGER,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `);
    await run(`ALTER TABLE attendance_logs ADD COLUMN IF NOT EXISTS rfid_tag_uid TEXT`);
    await run(`ALTER TABLE attendance_logs ADD COLUMN IF NOT EXISTS clock_in TIMESTAMPTZ`);
    await run(`ALTER TABLE attendance_logs ADD COLUMN IF NOT EXISTS clock_out TIMESTAMPTZ`);
    await run(`ALTER TABLE attendance_logs ADD COLUMN IF NOT EXISTS gate_location TEXT NOT NULL DEFAULT 'Main Gate'`);
    await run(`ALTER TABLE attendance_logs ADD COLUMN IF NOT EXISTS late_flag BOOLEAN NOT NULL DEFAULT false`);
    await run(`ALTER TABLE attendance_logs ADD COLUMN IF NOT EXISTS worked_minutes INTEGER`);
    await run(`ALTER TABLE attendance_logs ADD COLUMN IF NOT EXISTS created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()`);
    await run(`CREATE INDEX IF NOT EXISTS idx_attendance_user_clock_in ON attendance_logs(user_id, clock_in DESC)`);

    await run(`
      CREATE TABLE IF NOT EXISTS worker_zone_logs (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        zone_name TEXT NOT NULL,
        entered_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `);
    await run(`ALTER TABLE worker_zone_logs ADD COLUMN IF NOT EXISTS zone_name TEXT NOT NULL DEFAULT 'warehouse'`);
    await run(`ALTER TABLE worker_zone_logs ADD COLUMN IF NOT EXISTS entered_at TIMESTAMPTZ NOT NULL DEFAULT NOW()`);
    await run(`CREATE INDEX IF NOT EXISTS idx_zone_logs_user_entered ON worker_zone_logs(user_id, entered_at DESC)`);
    await run(`
      UPDATE worker_zone_logs
      SET zone_name = 'warehouse'
      WHERE zone_name IS NULL
         OR zone_name NOT IN ('mixing_room', 'warehouse', 'loading_dock')
    `);

    await run(`
      DO $$
      BEGIN
        IF EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'worker_zone_logs_zone_name_check') THEN
          ALTER TABLE worker_zone_logs DROP CONSTRAINT worker_zone_logs_zone_name_check;
        END IF;
      END $$;
    `);
    await run(`
      ALTER TABLE worker_zone_logs
      ADD CONSTRAINT worker_zone_logs_zone_name_check
      CHECK (zone_name IN ('mixing_room', 'warehouse', 'loading_dock'))
    `);

    await run(`
      CREATE TABLE IF NOT EXISTS paint_formulas (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        formula_code TEXT NOT NULL UNIQUE,
        name TEXT NOT NULL,
        ingredients JSONB NOT NULL DEFAULT '[]'::jsonb,
        notes TEXT,
        created_by UUID REFERENCES users(id) ON DELETE SET NULL,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `);

    await run(`ALTER TABLE production_batches ADD COLUMN IF NOT EXISTS formula_id UUID REFERENCES paint_formulas(id) ON DELETE SET NULL`);
    await run(`ALTER TABLE production_batches ADD COLUMN IF NOT EXISTS planned_output NUMERIC(12,2) NOT NULL DEFAULT 0`);
    await run(`ALTER TABLE production_batches ADD COLUMN IF NOT EXISTS actual_output NUMERIC(12,2) NOT NULL DEFAULT 0`);
    await run(`ALTER TABLE production_batches ADD COLUMN IF NOT EXISTS waste_quantity NUMERIC(12,2) NOT NULL DEFAULT 0`);
    await run(`ALTER TABLE production_batches ADD COLUMN IF NOT EXISTS production_start_at TIMESTAMPTZ`);
    await run(`ALTER TABLE production_batches ADD COLUMN IF NOT EXISTS production_end_at TIMESTAMPTZ`);
    await run(`ALTER TABLE production_batches ADD COLUMN IF NOT EXISTS qc_status TEXT`);

    await run(`
      UPDATE production_batches
      SET planned_output = COALESCE(planned_output, quantity),
          actual_output = COALESCE(actual_output, 0),
          waste_quantity = COALESCE(waste_quantity, GREATEST(COALESCE(planned_output, quantity) - COALESCE(actual_output, 0), 0)),
          qc_status = COALESCE(qc_status, 'pending')
    `);

    await run(`ALTER TABLE production_batches ALTER COLUMN qc_status SET DEFAULT 'pending'`);
    await run(`ALTER TABLE production_batches ALTER COLUMN qc_status SET NOT NULL`);

    await run(`
      DO $$
      BEGIN
        IF EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'production_batches_status_check') THEN
          ALTER TABLE production_batches DROP CONSTRAINT production_batches_status_check;
        END IF;
      END $$;
    `);

    await run(`
      ALTER TABLE production_batches
      ADD CONSTRAINT production_batches_status_check
      CHECK (status IN ('pending','mixing','testing','packaging','in_progress','completed','approved','rejected'))
    `);

    await run(`
      DO $$
      BEGIN
        IF EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'production_batches_qc_status_check') THEN
          ALTER TABLE production_batches DROP CONSTRAINT production_batches_qc_status_check;
        END IF;
      END $$;
    `);

    await run(`
      ALTER TABLE production_batches
      ADD CONSTRAINT production_batches_qc_status_check
      CHECK (qc_status IN ('pending','approved','rejected'))
    `);

    await run(`ALTER TABLE materials ADD COLUMN IF NOT EXISTS sku TEXT`);
    await run(`ALTER TABLE materials ADD COLUMN IF NOT EXISTS material_type TEXT NOT NULL DEFAULT 'chemical'`);
    await run(`CREATE UNIQUE INDEX IF NOT EXISTS idx_materials_sku ON materials(sku) WHERE sku IS NOT NULL`);

    await run(`
      CREATE TABLE IF NOT EXISTS batch_materials (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        batch_id UUID NOT NULL REFERENCES production_batches(id) ON DELETE CASCADE,
        material_id UUID NOT NULL REFERENCES materials(id) ON DELETE RESTRICT,
        quantity_used NUMERIC(12,2) NOT NULL DEFAULT 0,
        unit TEXT NOT NULL DEFAULT 'unit',
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `);
    await run(`ALTER TABLE batch_materials ADD COLUMN IF NOT EXISTS quantity_used NUMERIC(12,2) NOT NULL DEFAULT 0`);
    await run(`ALTER TABLE batch_materials ADD COLUMN IF NOT EXISTS unit TEXT NOT NULL DEFAULT 'unit'`);
    await run(`ALTER TABLE batch_materials ADD COLUMN IF NOT EXISTS created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()`);

    await run(`
      CREATE TABLE IF NOT EXISTS batch_corrections (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        batch_id UUID NOT NULL REFERENCES production_batches(id) ON DELETE CASCADE,
        corrected_by UUID REFERENCES users(id) ON DELETE SET NULL,
        reason TEXT NOT NULL,
        correction_data JSONB NOT NULL DEFAULT '{}'::jsonb,
        previous_status TEXT,
        next_status TEXT,
        previous_qc_status TEXT,
        next_qc_status TEXT,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `);

    await run(`CREATE INDEX IF NOT EXISTS idx_batch_corrections_batch ON batch_corrections(batch_id, created_at DESC)`);

    await run(`
      CREATE TABLE IF NOT EXISTS qc_tests (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        batch_id UUID NOT NULL REFERENCES production_batches(id) ON DELETE CASCADE,
        tested_by UUID REFERENCES users(id) ON DELETE SET NULL,
        viscosity NUMERIC(10,4) NOT NULL,
        density NUMERIC(10,4) NOT NULL,
        color_accuracy NUMERIC(10,4) NOT NULL,
        status TEXT NOT NULL CHECK (status IN ('pending','approved','rejected')),
        remarks TEXT,
        tested_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `);
    await run(`CREATE INDEX IF NOT EXISTS idx_qc_tests_batch ON qc_tests(batch_id, tested_at DESC)`);

    await run(`
      CREATE TABLE IF NOT EXISTS notifications (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        title TEXT NOT NULL,
        message TEXT NOT NULL,
        category TEXT NOT NULL DEFAULT 'general',
        route TEXT,
        metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
        source_type TEXT,
        source_id UUID,
        is_read BOOLEAN NOT NULL DEFAULT false,
        read_at TIMESTAMPTZ,
        created_by UUID REFERENCES users(id) ON DELETE SET NULL,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `);
    await run(`ALTER TABLE notifications ADD COLUMN IF NOT EXISTS category TEXT NOT NULL DEFAULT 'general'`);
    await run(`ALTER TABLE notifications ADD COLUMN IF NOT EXISTS route TEXT`);
    await run(`ALTER TABLE notifications ADD COLUMN IF NOT EXISTS metadata JSONB NOT NULL DEFAULT '{}'::jsonb`);
    await run(`ALTER TABLE notifications ADD COLUMN IF NOT EXISTS source_type TEXT`);
    await run(`ALTER TABLE notifications ADD COLUMN IF NOT EXISTS source_id UUID`);
    await run(`ALTER TABLE notifications ADD COLUMN IF NOT EXISTS is_read BOOLEAN NOT NULL DEFAULT false`);
    await run(`ALTER TABLE notifications ADD COLUMN IF NOT EXISTS read_at TIMESTAMPTZ`);
    await run(`ALTER TABLE notifications ADD COLUMN IF NOT EXISTS created_by UUID REFERENCES users(id) ON DELETE SET NULL`);
    await run(`ALTER TABLE notifications ADD COLUMN IF NOT EXISTS created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()`);
    await run(`CREATE INDEX IF NOT EXISTS idx_notifications_user_created ON notifications(user_id, created_at DESC)`);
    await run(`CREATE INDEX IF NOT EXISTS idx_notifications_user_unread ON notifications(user_id, is_read, created_at DESC)`);

    await run(`
      CREATE TABLE IF NOT EXISTS push_subscriptions (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        endpoint TEXT NOT NULL UNIQUE,
        p256dh TEXT NOT NULL,
        auth TEXT NOT NULL,
        user_agent TEXT,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        last_seen_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `);
    await run(`ALTER TABLE push_subscriptions ADD COLUMN IF NOT EXISTS p256dh TEXT NOT NULL DEFAULT ''`);
    await run(`ALTER TABLE push_subscriptions ADD COLUMN IF NOT EXISTS auth TEXT NOT NULL DEFAULT ''`);
    await run(`ALTER TABLE push_subscriptions ADD COLUMN IF NOT EXISTS user_agent TEXT`);
    await run(`ALTER TABLE push_subscriptions ADD COLUMN IF NOT EXISTS created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()`);
    await run(`ALTER TABLE push_subscriptions ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()`);
    await run(`ALTER TABLE push_subscriptions ADD COLUMN IF NOT EXISTS last_seen_at TIMESTAMPTZ NOT NULL DEFAULT NOW()`);
    await run(`CREATE INDEX IF NOT EXISTS idx_push_subscriptions_user ON push_subscriptions(user_id)`);

    await run(`
      CREATE TABLE IF NOT EXISTS conversations (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        conversation_type TEXT NOT NULL DEFAULT 'direct',
        direct_key TEXT NOT NULL UNIQUE,
        created_by UUID REFERENCES users(id) ON DELETE SET NULL,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `);
    await run(`ALTER TABLE conversations ADD COLUMN IF NOT EXISTS conversation_type TEXT NOT NULL DEFAULT 'direct'`);
    await run(`ALTER TABLE conversations ADD COLUMN IF NOT EXISTS direct_key TEXT`);
    await run(`ALTER TABLE conversations ADD COLUMN IF NOT EXISTS created_by UUID REFERENCES users(id) ON DELETE SET NULL`);
    await run(`ALTER TABLE conversations ADD COLUMN IF NOT EXISTS created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()`);
    await run(`ALTER TABLE conversations ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()`);
    await run(`CREATE UNIQUE INDEX IF NOT EXISTS idx_conversations_direct_key ON conversations(direct_key)`);
    await run(`CREATE INDEX IF NOT EXISTS idx_conversations_updated_at ON conversations(updated_at DESC)`);

    await run(`
      CREATE TABLE IF NOT EXISTS conversation_participants (
        conversation_id UUID NOT NULL REFERENCES conversations(id) ON DELETE CASCADE,
        user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        joined_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        last_read_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        PRIMARY KEY (conversation_id, user_id)
      )
    `);
    await run(`ALTER TABLE conversation_participants ADD COLUMN IF NOT EXISTS joined_at TIMESTAMPTZ NOT NULL DEFAULT NOW()`);
    await run(`ALTER TABLE conversation_participants ADD COLUMN IF NOT EXISTS last_read_at TIMESTAMPTZ NOT NULL DEFAULT NOW()`);
    await run(`CREATE INDEX IF NOT EXISTS idx_conversation_participants_user ON conversation_participants(user_id, conversation_id)`);

    await run(`
      CREATE TABLE IF NOT EXISTS messages (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        conversation_id UUID NOT NULL REFERENCES conversations(id) ON DELETE CASCADE,
        sender_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
        body TEXT NOT NULL,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `);
    await run(`ALTER TABLE messages ADD COLUMN IF NOT EXISTS created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()`);
    await run(`CREATE INDEX IF NOT EXISTS idx_messages_conversation_created ON messages(conversation_id, created_at DESC)`);

    await run(`
      CREATE TABLE IF NOT EXISTS fleet_trucks (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        truck_code TEXT NOT NULL UNIQUE,
        gps_device_id TEXT NOT NULL UNIQUE,
        current_driver_id UUID REFERENCES users(id) ON DELETE SET NULL,
        current_lat NUMERIC(10,7),
        current_lng NUMERIC(10,7),
        status TEXT NOT NULL DEFAULT 'idle',
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `);
    await run(`ALTER TABLE fleet_trucks ADD COLUMN IF NOT EXISTS current_driver_id UUID REFERENCES users(id) ON DELETE SET NULL`);
    await run(`ALTER TABLE fleet_trucks ADD COLUMN IF NOT EXISTS current_lat NUMERIC(10,7)`);
    await run(`ALTER TABLE fleet_trucks ADD COLUMN IF NOT EXISTS current_lng NUMERIC(10,7)`);
    await run(`ALTER TABLE fleet_trucks ADD COLUMN IF NOT EXISTS status TEXT NOT NULL DEFAULT 'idle'`);
    await run(`ALTER TABLE fleet_trucks ADD COLUMN IF NOT EXISTS created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()`);
    await run(`ALTER TABLE fleet_trucks ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()`);

    await run(`
      DO $$
      BEGIN
        IF EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'fleet_trucks_status_check') THEN
          ALTER TABLE fleet_trucks DROP CONSTRAINT fleet_trucks_status_check;
        END IF;
      END $$;
    `);
    await run(`
      ALTER TABLE fleet_trucks
      ADD CONSTRAINT fleet_trucks_status_check
      CHECK (status IN ('idle','assigned','in_transit','arrived','maintenance'))
    `);

    await run(`
      CREATE TABLE IF NOT EXISTS fleet_trips (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        trip_code TEXT NOT NULL UNIQUE,
        truck_id UUID NOT NULL REFERENCES fleet_trucks(id) ON DELETE CASCADE,
        driver_id UUID REFERENCES users(id) ON DELETE SET NULL,
        destination TEXT NOT NULL,
        destination_lat NUMERIC(10,7),
        destination_lng NUMERIC(10,7),
        status TEXT NOT NULL DEFAULT 'planned',
        start_time TIMESTAMPTZ,
        end_time TIMESTAMPTZ,
        created_by UUID REFERENCES users(id) ON DELETE SET NULL,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `);
    await run(`ALTER TABLE fleet_trips ADD COLUMN IF NOT EXISTS destination_lat NUMERIC(10,7)`);
    await run(`ALTER TABLE fleet_trips ADD COLUMN IF NOT EXISTS destination_lng NUMERIC(10,7)`);
    await run(`ALTER TABLE fleet_trips ADD COLUMN IF NOT EXISTS status TEXT NOT NULL DEFAULT 'planned'`);
    await run(`ALTER TABLE fleet_trips ADD COLUMN IF NOT EXISTS start_time TIMESTAMPTZ`);
    await run(`ALTER TABLE fleet_trips ADD COLUMN IF NOT EXISTS end_time TIMESTAMPTZ`);
    await run(`ALTER TABLE fleet_trips ADD COLUMN IF NOT EXISTS created_by UUID REFERENCES users(id) ON DELETE SET NULL`);
    await run(`ALTER TABLE fleet_trips ADD COLUMN IF NOT EXISTS created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()`);
    await run(`ALTER TABLE fleet_trips ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()`);

    await run(`
      DO $$
      BEGIN
        IF EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'fleet_trips_status_check') THEN
          ALTER TABLE fleet_trips DROP CONSTRAINT fleet_trips_status_check;
        END IF;
      END $$;
    `);
    await run(`
      ALTER TABLE fleet_trips
      ADD CONSTRAINT fleet_trips_status_check
      CHECK (status IN ('planned','assigned','en_route','arrived','completed','cancelled'))
    `);

    await run(`
      CREATE TABLE IF NOT EXISTS trip_batches (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        trip_id UUID NOT NULL REFERENCES fleet_trips(id) ON DELETE CASCADE,
        batch_id UUID NOT NULL REFERENCES production_batches(id) ON DELETE CASCADE,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        UNIQUE (trip_id, batch_id)
      )
    `);
    await run(`ALTER TABLE trip_batches ADD COLUMN IF NOT EXISTS created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()`);

    await run(`
      CREATE TABLE IF NOT EXISTS fleet_facility_settings (
        singleton BOOLEAN PRIMARY KEY DEFAULT TRUE,
        name TEXT NOT NULL DEFAULT 'Main Dispatch Hub',
        lat NUMERIC(10,7),
        lng NUMERIC(10,7),
        radius_meters INTEGER NOT NULL DEFAULT 300,
        updated_by UUID REFERENCES users(id) ON DELETE SET NULL,
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `);
    await run(`ALTER TABLE fleet_facility_settings ADD COLUMN IF NOT EXISTS name TEXT NOT NULL DEFAULT 'Main Dispatch Hub'`);
    await run(`ALTER TABLE fleet_facility_settings ADD COLUMN IF NOT EXISTS lat NUMERIC(10,7)`);
    await run(`ALTER TABLE fleet_facility_settings ADD COLUMN IF NOT EXISTS lng NUMERIC(10,7)`);
    await run(`ALTER TABLE fleet_facility_settings ADD COLUMN IF NOT EXISTS radius_meters INTEGER NOT NULL DEFAULT 300`);
    await run(`ALTER TABLE fleet_facility_settings ADD COLUMN IF NOT EXISTS updated_by UUID REFERENCES users(id) ON DELETE SET NULL`);
    await run(`ALTER TABLE fleet_facility_settings ADD COLUMN IF NOT EXISTS updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()`);
    await run(`
      DO $$
      BEGIN
        IF EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'fleet_facility_settings_singleton_check') THEN
          ALTER TABLE fleet_facility_settings DROP CONSTRAINT fleet_facility_settings_singleton_check;
        END IF;
      END $$;
    `);
    await run(`
      ALTER TABLE fleet_facility_settings
      ADD CONSTRAINT fleet_facility_settings_singleton_check
      CHECK (singleton)
    `);

    await run(`
      CREATE TABLE IF NOT EXISTS geofence_events (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        trip_id UUID NOT NULL REFERENCES fleet_trips(id) ON DELETE CASCADE,
        truck_id UUID NOT NULL REFERENCES fleet_trucks(id) ON DELETE CASCADE,
        event_type TEXT NOT NULL,
        latitude NUMERIC(10,7) NOT NULL,
        longitude NUMERIC(10,7) NOT NULL,
        recorded_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `);
    await run(`ALTER TABLE geofence_events ADD COLUMN IF NOT EXISTS recorded_at TIMESTAMPTZ NOT NULL DEFAULT NOW()`);

    await run(`
      CREATE TABLE IF NOT EXISTS trip_location_points (
        id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
        trip_id UUID NOT NULL REFERENCES fleet_trips(id) ON DELETE CASCADE,
        truck_id UUID NOT NULL REFERENCES fleet_trucks(id) ON DELETE CASCADE,
        latitude NUMERIC(10,7) NOT NULL,
        longitude NUMERIC(10,7) NOT NULL,
        recorded_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      )
    `);
    await run(`ALTER TABLE trip_location_points ADD COLUMN IF NOT EXISTS recorded_at TIMESTAMPTZ NOT NULL DEFAULT NOW()`);

    await run(`
      DO $$
      BEGIN
        IF EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'geofence_events_event_type_check') THEN
          ALTER TABLE geofence_events DROP CONSTRAINT geofence_events_event_type_check;
        END IF;
      END $$;
    `);
    await run(`
      ALTER TABLE geofence_events
      ADD CONSTRAINT geofence_events_event_type_check
      CHECK (event_type IN ('left_facility','returned_to_facility','entered_destination','left_destination'))
    `);

    await run(`CREATE INDEX IF NOT EXISTS idx_fleet_trips_status ON fleet_trips(status)`);
    await run(`CREATE INDEX IF NOT EXISTS idx_geofence_events_trip_recorded ON geofence_events(trip_id, recorded_at DESC)`);
    await run(`CREATE INDEX IF NOT EXISTS idx_trip_location_points_trip_recorded ON trip_location_points(trip_id, recorded_at DESC)`);

    logger.info('Schema compatibility patch applied');
  } catch (error) {
    logger.error('Schema compatibility patch failed', error);
    throw error;
  }
};
