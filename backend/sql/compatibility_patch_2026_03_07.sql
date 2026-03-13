BEGIN;

CREATE EXTENSION IF NOT EXISTS pgcrypto;

CREATE TABLE IF NOT EXISTS audit_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES users(id) ON DELETE SET NULL,
  action TEXT NOT NULL,
  resource_type TEXT NOT NULL,
  resource_id UUID,
  details JSONB,
  ip_address TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE audit_logs ADD COLUMN IF NOT EXISTS user_id UUID REFERENCES users(id) ON DELETE SET NULL;
ALTER TABLE audit_logs ADD COLUMN IF NOT EXISTS action TEXT NOT NULL DEFAULT 'legacy_action';
ALTER TABLE audit_logs ADD COLUMN IF NOT EXISTS resource_type TEXT NOT NULL DEFAULT 'legacy_resource';
ALTER TABLE audit_logs ADD COLUMN IF NOT EXISTS resource_id UUID;
ALTER TABLE audit_logs ADD COLUMN IF NOT EXISTS details JSONB;
ALTER TABLE audit_logs ADD COLUMN IF NOT EXISTS ip_address TEXT;
ALTER TABLE audit_logs ADD COLUMN IF NOT EXISTS created_at TIMESTAMPTZ NOT NULL DEFAULT NOW();
CREATE INDEX IF NOT EXISTS idx_audit_user ON audit_logs(user_id);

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
);

ALTER TABLE transaction_ledger ADD COLUMN IF NOT EXISTS block_number INTEGER NOT NULL DEFAULT 0;
ALTER TABLE transaction_ledger ADD COLUMN IF NOT EXISTS transaction_hash TEXT;
ALTER TABLE transaction_ledger ADD COLUMN IF NOT EXISTS previous_hash TEXT;
ALTER TABLE transaction_ledger ADD COLUMN IF NOT EXISTS transaction_type TEXT;
ALTER TABLE transaction_ledger ADD COLUMN IF NOT EXISTS entity_type TEXT NOT NULL DEFAULT 'legacy_entity';
ALTER TABLE transaction_ledger ADD COLUMN IF NOT EXISTS entity_id UUID;
ALTER TABLE transaction_ledger ADD COLUMN IF NOT EXISTS data_hash TEXT;
ALTER TABLE transaction_ledger ADD COLUMN IF NOT EXISTS action TEXT NOT NULL DEFAULT 'legacy_action';
ALTER TABLE transaction_ledger ADD COLUMN IF NOT EXISTS data JSONB;
ALTER TABLE transaction_ledger ADD COLUMN IF NOT EXISTS created_by UUID REFERENCES users(id) ON DELETE SET NULL;
ALTER TABLE transaction_ledger ADD COLUMN IF NOT EXISTS created_at TIMESTAMPTZ NOT NULL DEFAULT NOW();

WITH ranked AS (
  SELECT id, ROW_NUMBER() OVER (ORDER BY created_at, id) AS block_number
  FROM transaction_ledger
)
UPDATE transaction_ledger
SET block_number = ranked.block_number
FROM ranked
WHERE transaction_ledger.id = ranked.id
  AND (transaction_ledger.block_number IS NULL OR transaction_ledger.block_number = 0);

CREATE UNIQUE INDEX IF NOT EXISTS idx_transaction_ledger_hash ON transaction_ledger(transaction_hash);
CREATE INDEX IF NOT EXISTS idx_ledger_entity ON transaction_ledger(entity_type, entity_id);

ALTER TABLE users ADD COLUMN IF NOT EXISTS rfid_tag_uid TEXT;
ALTER TABLE users ADD COLUMN IF NOT EXISTS shift_start TIME;
ALTER TABLE users ADD COLUMN IF NOT EXISTS shift_end TIME;
ALTER TABLE users ADD COLUMN IF NOT EXISTS default_gate TEXT;
CREATE INDEX IF NOT EXISTS idx_users_rfid_uid ON users(rfid_tag_uid);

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
);

ALTER TABLE attendance_logs ADD COLUMN IF NOT EXISTS rfid_tag_uid TEXT;
ALTER TABLE attendance_logs ADD COLUMN IF NOT EXISTS clock_in TIMESTAMPTZ;
ALTER TABLE attendance_logs ADD COLUMN IF NOT EXISTS clock_out TIMESTAMPTZ;
ALTER TABLE attendance_logs ADD COLUMN IF NOT EXISTS gate_location TEXT NOT NULL DEFAULT 'Main Gate';
ALTER TABLE attendance_logs ADD COLUMN IF NOT EXISTS late_flag BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE attendance_logs ADD COLUMN IF NOT EXISTS worked_minutes INTEGER;
ALTER TABLE attendance_logs ADD COLUMN IF NOT EXISTS created_at TIMESTAMPTZ NOT NULL DEFAULT NOW();
CREATE INDEX IF NOT EXISTS idx_attendance_user_clock_in ON attendance_logs(user_id, clock_in DESC);

CREATE TABLE IF NOT EXISTS worker_zone_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  zone_name TEXT NOT NULL,
  entered_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE worker_zone_logs ADD COLUMN IF NOT EXISTS zone_name TEXT NOT NULL DEFAULT 'warehouse';
ALTER TABLE worker_zone_logs ADD COLUMN IF NOT EXISTS entered_at TIMESTAMPTZ NOT NULL DEFAULT NOW();
CREATE INDEX IF NOT EXISTS idx_zone_logs_user_entered ON worker_zone_logs(user_id, entered_at DESC);
UPDATE worker_zone_logs
SET zone_name = 'warehouse'
WHERE zone_name IS NULL
   OR zone_name NOT IN ('mixing_room', 'warehouse', 'loading_dock');

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'worker_zone_logs_zone_name_check') THEN
    ALTER TABLE worker_zone_logs DROP CONSTRAINT worker_zone_logs_zone_name_check;
  END IF;
END $$;

ALTER TABLE worker_zone_logs
ADD CONSTRAINT worker_zone_logs_zone_name_check
CHECK (zone_name IN ('mixing_room', 'warehouse', 'loading_dock'));

CREATE TABLE IF NOT EXISTS paint_formulas (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  formula_code TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  ingredients JSONB NOT NULL DEFAULT '[]'::jsonb,
  notes TEXT,
  created_by UUID REFERENCES users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE production_batches ADD COLUMN IF NOT EXISTS formula_id UUID REFERENCES paint_formulas(id) ON DELETE SET NULL;
ALTER TABLE production_batches ADD COLUMN IF NOT EXISTS planned_output NUMERIC(12,2) NOT NULL DEFAULT 0;
ALTER TABLE production_batches ADD COLUMN IF NOT EXISTS actual_output NUMERIC(12,2) NOT NULL DEFAULT 0;
ALTER TABLE production_batches ADD COLUMN IF NOT EXISTS waste_quantity NUMERIC(12,2) NOT NULL DEFAULT 0;
ALTER TABLE production_batches ADD COLUMN IF NOT EXISTS production_start_at TIMESTAMPTZ;
ALTER TABLE production_batches ADD COLUMN IF NOT EXISTS production_end_at TIMESTAMPTZ;
ALTER TABLE production_batches ADD COLUMN IF NOT EXISTS qc_status TEXT;

UPDATE production_batches
SET planned_output = COALESCE(planned_output, quantity),
    actual_output = COALESCE(actual_output, 0),
    waste_quantity = COALESCE(waste_quantity, GREATEST(COALESCE(planned_output, quantity) - COALESCE(actual_output, 0), 0)),
    qc_status = COALESCE(qc_status, 'pending');

ALTER TABLE production_batches ALTER COLUMN qc_status SET DEFAULT 'pending';
ALTER TABLE production_batches ALTER COLUMN qc_status SET NOT NULL;

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'production_batches_status_check') THEN
    ALTER TABLE production_batches DROP CONSTRAINT production_batches_status_check;
  END IF;
END $$;

ALTER TABLE production_batches
ADD CONSTRAINT production_batches_status_check
CHECK (status IN ('pending','mixing','testing','packaging','in_progress','completed','approved','rejected'));

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'production_batches_qc_status_check') THEN
    ALTER TABLE production_batches DROP CONSTRAINT production_batches_qc_status_check;
  END IF;
END $$;

ALTER TABLE production_batches
ADD CONSTRAINT production_batches_qc_status_check
CHECK (qc_status IN ('pending','approved','rejected'));

ALTER TABLE materials ADD COLUMN IF NOT EXISTS sku TEXT;
ALTER TABLE materials ADD COLUMN IF NOT EXISTS material_type TEXT NOT NULL DEFAULT 'chemical';
CREATE UNIQUE INDEX IF NOT EXISTS idx_materials_sku ON materials(sku) WHERE sku IS NOT NULL;

CREATE TABLE IF NOT EXISTS batch_materials (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  batch_id UUID NOT NULL REFERENCES production_batches(id) ON DELETE CASCADE,
  material_id UUID NOT NULL REFERENCES materials(id) ON DELETE RESTRICT,
  quantity_used NUMERIC(12,2) NOT NULL DEFAULT 0,
  unit TEXT NOT NULL DEFAULT 'unit',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE batch_materials ADD COLUMN IF NOT EXISTS quantity_used NUMERIC(12,2) NOT NULL DEFAULT 0;
ALTER TABLE batch_materials ADD COLUMN IF NOT EXISTS unit TEXT NOT NULL DEFAULT 'unit';
ALTER TABLE batch_materials ADD COLUMN IF NOT EXISTS created_at TIMESTAMPTZ NOT NULL DEFAULT NOW();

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
);

CREATE INDEX IF NOT EXISTS idx_batch_corrections_batch ON batch_corrections(batch_id, created_at DESC);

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
);

CREATE INDEX IF NOT EXISTS idx_qc_tests_batch ON qc_tests(batch_id, tested_at DESC);

COMMIT;
