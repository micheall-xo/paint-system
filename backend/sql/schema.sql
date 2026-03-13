CREATE EXTENSION IF NOT EXISTS pgcrypto;

CREATE TABLE IF NOT EXISTS users (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  email TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  role TEXT NOT NULL CHECK (role IN ('admin','manager','worker','customer','driver','technician','qc_technician')),
  first_name TEXT NOT NULL,
  last_name TEXT NOT NULL,
  phone TEXT,
  rfid_tag_uid TEXT UNIQUE,
  shift_start TIME,
  shift_end TIME,
  default_gate TEXT,
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS user_sessions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  token_hash TEXT NOT NULL,
  device_info JSONB,
  ip_address TEXT,
  expires_at TIMESTAMPTZ NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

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

CREATE TABLE IF NOT EXISTS worker_zone_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  zone_name TEXT NOT NULL CHECK (zone_name IN ('mixing_room', 'warehouse', 'loading_dock')),
  entered_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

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

CREATE TABLE IF NOT EXISTS paint_products (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  sku TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  color_code TEXT,
  unit_price NUMERIC(12,2) NOT NULL DEFAULT 0,
  unit_size TEXT,
  category TEXT,
  description TEXT,
  formulation JSONB,
  is_active BOOLEAN NOT NULL DEFAULT true,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS orders (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  order_number TEXT NOT NULL UNIQUE,
  customer_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  total_amount NUMERIC(12,2) NOT NULL DEFAULT 0,
  shipping_address JSONB,
  status TEXT NOT NULL CHECK (status IN ('pending','paid','cancelled','shipped','completed')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS order_items (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id UUID NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  product_id UUID NOT NULL REFERENCES paint_products(id) ON DELETE RESTRICT,
  batch_id UUID,
  quantity INTEGER NOT NULL CHECK (quantity > 0),
  unit_price NUMERIC(12,2) NOT NULL DEFAULT 0,
  subtotal NUMERIC(12,2) NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS production_batches (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  batch_number TEXT NOT NULL UNIQUE,
  product_id UUID NOT NULL REFERENCES paint_products(id) ON DELETE RESTRICT,
  formula_id UUID REFERENCES paint_formulas(id) ON DELETE SET NULL,
  quantity NUMERIC(12,2) NOT NULL DEFAULT 0,
  planned_output NUMERIC(12,2) NOT NULL DEFAULT 0,
  actual_output NUMERIC(12,2) NOT NULL DEFAULT 0,
  waste_quantity NUMERIC(12,2) NOT NULL DEFAULT 0,
  production_start_at TIMESTAMPTZ,
  production_end_at TIMESTAMPTZ,
  production_date DATE,
  expiry_date DATE,
  assigned_worker_id UUID REFERENCES users(id) ON DELETE SET NULL,
  approved_by UUID REFERENCES users(id) ON DELETE SET NULL,
  approved_at TIMESTAMPTZ,
  status TEXT NOT NULL CHECK (status IN ('pending','mixing','testing','packaging','in_progress','completed','approved','rejected')),
  qc_status TEXT NOT NULL DEFAULT 'pending' CHECK (qc_status IN ('pending','approved','rejected')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS tasks (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  title TEXT NOT NULL,
  description TEXT,
  assigned_to UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  assigned_by UUID REFERENCES users(id) ON DELETE SET NULL,
  batch_id UUID REFERENCES production_batches(id) ON DELETE SET NULL,
  priority TEXT NOT NULL DEFAULT 'medium' CHECK (priority IN ('low','medium','high')),
  due_date DATE,
  status TEXT NOT NULL CHECK (status IN ('pending','in_progress','completed')),
  completed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS materials (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  sku TEXT UNIQUE,
  name TEXT NOT NULL,
  material_type TEXT NOT NULL DEFAULT 'chemical' CHECK (material_type IN ('pigment','chemical','additive','solvent')),
  unit TEXT NOT NULL,
  current_stock NUMERIC(12,2) NOT NULL DEFAULT 0,
  reorder_level NUMERIC(12,2) NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS batch_materials (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  batch_id UUID NOT NULL REFERENCES production_batches(id) ON DELETE CASCADE,
  material_id UUID NOT NULL REFERENCES materials(id) ON DELETE RESTRICT,
  quantity_used NUMERIC(12,2) NOT NULL DEFAULT 0,
  unit TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS nfc_tags (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  tag_uid TEXT NOT NULL UNIQUE,
  batch_id UUID REFERENCES production_batches(id) ON DELETE SET NULL,
  is_active BOOLEAN NOT NULL DEFAULT true,
  registered_by UUID REFERENCES users(id) ON DELETE SET NULL,
  registered_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS inventory_movements (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  batch_id UUID NOT NULL REFERENCES production_batches(id) ON DELETE CASCADE,
  nfc_tag_id UUID REFERENCES nfc_tags(id) ON DELETE SET NULL,
  movement_type TEXT NOT NULL DEFAULT 'in' CHECK (movement_type IN ('in','out','adjustment','production','shipment','inventory','return')),
  quantity NUMERIC(12,2) NOT NULL DEFAULT 0,
  location TEXT,
  device_info JSONB,
  location_data JSONB,
  scan_timestamp TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  scanned_by UUID REFERENCES users(id) ON DELETE SET NULL,
  notes TEXT
);

CREATE TABLE IF NOT EXISTS material_containers (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  material_id UUID NOT NULL REFERENCES materials(id) ON DELETE CASCADE,
  container_code TEXT NOT NULL UNIQUE,
  container_type TEXT NOT NULL CHECK (container_type IN ('pigment','chemical')),
  lot_number TEXT,
  initial_quantity NUMERIC(12,2) NOT NULL CHECK (initial_quantity > 0),
  current_quantity NUMERIC(12,2) NOT NULL CHECK (current_quantity >= 0),
  unit TEXT NOT NULL,
  expiry_date DATE,
  is_active BOOLEAN NOT NULL DEFAULT true,
  status TEXT NOT NULL DEFAULT 'available' CHECK (status IN ('available','in_use','depleted','quarantined')),
  created_by UUID REFERENCES users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS material_scan_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  batch_id UUID NOT NULL REFERENCES production_batches(id) ON DELETE CASCADE,
  material_id UUID NOT NULL REFERENCES materials(id) ON DELETE RESTRICT,
  container_id UUID REFERENCES material_containers(id) ON DELETE SET NULL,
  scanned_by UUID REFERENCES users(id) ON DELETE SET NULL,
  scan_code TEXT NOT NULL,
  quantity_used NUMERIC(12,2) NOT NULL CHECK (quantity_used > 0),
  unit TEXT NOT NULL,
  is_formula_match BOOLEAN NOT NULL DEFAULT false,
  notes TEXT,
  scan_timestamp TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS equipment_assets (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  asset_code TEXT NOT NULL UNIQUE,
  machine_name TEXT NOT NULL,
  machine_type TEXT,
  location TEXT,
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active','maintenance_due','out_of_service')),
  last_service_date DATE,
  next_service_date DATE,
  created_by UUID REFERENCES users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS equipment_maintenance_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  equipment_id UUID NOT NULL REFERENCES equipment_assets(id) ON DELETE CASCADE,
  performed_by UUID REFERENCES users(id) ON DELETE SET NULL,
  operation_type TEXT NOT NULL,
  description TEXT NOT NULL,
  performed_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  next_service_date DATE,
  notes TEXT
);

CREATE TABLE IF NOT EXISTS payment_transactions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  payment_intent_id TEXT,
  transaction_hash TEXT NOT NULL UNIQUE,
  user_id UUID REFERENCES users(id) ON DELETE SET NULL,
  order_id UUID REFERENCES orders(id) ON DELETE SET NULL,
  amount NUMERIC(12,2) NOT NULL DEFAULT 0,
  currency TEXT NOT NULL DEFAULT 'USD',
  status TEXT NOT NULL CHECK (status IN ('pending','processing','completed','failed','refunded')),
  payment_method TEXT,
  provider_response JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS ml_models (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  model_type TEXT NOT NULL,
  version TEXT NOT NULL,
  accuracy NUMERIC(5,2),
  model_path TEXT,
  model_format TEXT,
  signature_path TEXT,
  metadata_path TEXT,
  is_active BOOLEAN NOT NULL DEFAULT true,
  deployed_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS ml_predictions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  batch_id UUID NOT NULL REFERENCES production_batches(id) ON DELETE CASCADE,
  model_id UUID NOT NULL REFERENCES ml_models(id) ON DELETE RESTRICT,
  prediction TEXT,
  confidence NUMERIC(5,2) DEFAULT 0,
  details JSONB,
  prediction_type TEXT,
  input_data JSONB,
  prediction_result JSONB,
  confidence_score NUMERIC(5,2),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS ml_anomalies (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  batch_id UUID REFERENCES production_batches(id) ON DELETE SET NULL,
  nfc_tag_id UUID REFERENCES nfc_tags(id) ON DELETE SET NULL,
  anomaly_type TEXT NOT NULL,
  severity TEXT NOT NULL DEFAULT 'medium' CHECK (severity IN ('low','medium','high','critical')),
  detected_by_model_id UUID REFERENCES ml_models(id) ON DELETE SET NULL,
  details JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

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

CREATE TABLE IF NOT EXISTS fleet_trucks (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  truck_code TEXT NOT NULL UNIQUE,
  gps_device_id TEXT NOT NULL UNIQUE,
  current_driver_id UUID REFERENCES users(id) ON DELETE SET NULL,
  current_lat NUMERIC(10,7),
  current_lng NUMERIC(10,7),
  status TEXT NOT NULL DEFAULT 'idle' CHECK (status IN ('idle','assigned','in_transit','arrived','maintenance')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS fleet_trips (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  trip_code TEXT NOT NULL UNIQUE,
  truck_id UUID NOT NULL REFERENCES fleet_trucks(id) ON DELETE CASCADE,
  driver_id UUID REFERENCES users(id) ON DELETE SET NULL,
  destination TEXT NOT NULL,
  destination_lat NUMERIC(10,7),
  destination_lng NUMERIC(10,7),
  status TEXT NOT NULL DEFAULT 'planned' CHECK (status IN ('planned','assigned','en_route','arrived','completed','cancelled')),
  start_time TIMESTAMPTZ,
  end_time TIMESTAMPTZ,
  created_by UUID REFERENCES users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS trip_batches (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  trip_id UUID NOT NULL REFERENCES fleet_trips(id) ON DELETE CASCADE,
  batch_id UUID NOT NULL REFERENCES production_batches(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (trip_id, batch_id)
);

CREATE TABLE IF NOT EXISTS fleet_facility_settings (
  singleton BOOLEAN PRIMARY KEY DEFAULT TRUE CHECK (singleton),
  name TEXT NOT NULL DEFAULT 'Main Dispatch Hub',
  lat NUMERIC(10,7),
  lng NUMERIC(10,7),
  radius_meters INTEGER NOT NULL DEFAULT 300,
  updated_by UUID REFERENCES users(id) ON DELETE SET NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS geofence_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  trip_id UUID NOT NULL REFERENCES fleet_trips(id) ON DELETE CASCADE,
  truck_id UUID NOT NULL REFERENCES fleet_trucks(id) ON DELETE CASCADE,
  event_type TEXT NOT NULL CHECK (event_type IN ('left_facility','returned_to_facility','entered_destination','left_destination')),
  latitude NUMERIC(10,7) NOT NULL,
  longitude NUMERIC(10,7) NOT NULL,
  recorded_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS trip_location_points (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  trip_id UUID NOT NULL REFERENCES fleet_trips(id) ON DELETE CASCADE,
  truck_id UUID NOT NULL REFERENCES fleet_trucks(id) ON DELETE CASCADE,
  latitude NUMERIC(10,7) NOT NULL,
  longitude NUMERIC(10,7) NOT NULL,
  recorded_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS offline_sync_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID REFERENCES users(id) ON DELETE SET NULL,
  event_type TEXT NOT NULL,
  payload JSONB NOT NULL,
  occurred_at TIMESTAMPTZ NOT NULL,
  received_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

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
);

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
);

CREATE TABLE IF NOT EXISTS conversations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  conversation_type TEXT NOT NULL DEFAULT 'direct',
  direct_key TEXT NOT NULL UNIQUE,
  created_by UUID REFERENCES users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS conversation_participants (
  conversation_id UUID NOT NULL REFERENCES conversations(id) ON DELETE CASCADE,
  user_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  joined_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  last_read_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY (conversation_id, user_id)
);

CREATE TABLE IF NOT EXISTS messages (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  conversation_id UUID NOT NULL REFERENCES conversations(id) ON DELETE CASCADE,
  sender_id UUID NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  body TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_users_role ON users(role);
CREATE INDEX IF NOT EXISTS idx_users_email ON users(email);
CREATE INDEX IF NOT EXISTS idx_users_rfid_uid ON users(rfid_tag_uid);
CREATE INDEX IF NOT EXISTS idx_tasks_assigned_to ON tasks(assigned_to);
CREATE INDEX IF NOT EXISTS idx_batches_status ON production_batches(status);
CREATE INDEX IF NOT EXISTS idx_batches_qc_status ON production_batches(qc_status);
CREATE INDEX IF NOT EXISTS idx_orders_customer ON orders(customer_id);
CREATE INDEX IF NOT EXISTS idx_transactions_order ON payment_transactions(order_id);
CREATE INDEX IF NOT EXISTS idx_transactions_user ON payment_transactions(user_id);
CREATE INDEX IF NOT EXISTS idx_audit_user ON audit_logs(user_id);
CREATE INDEX IF NOT EXISTS idx_ledger_entity ON transaction_ledger(entity_type, entity_id);
CREATE INDEX IF NOT EXISTS idx_attendance_user_clock_in ON attendance_logs(user_id, clock_in DESC);
CREATE INDEX IF NOT EXISTS idx_zone_logs_user_entered ON worker_zone_logs(user_id, entered_at DESC);
CREATE INDEX IF NOT EXISTS idx_fleet_trips_status ON fleet_trips(status);
CREATE INDEX IF NOT EXISTS idx_geofence_events_trip_recorded ON geofence_events(trip_id, recorded_at DESC);
CREATE INDEX IF NOT EXISTS idx_trip_location_points_trip_recorded ON trip_location_points(trip_id, recorded_at DESC);
CREATE INDEX IF NOT EXISTS idx_offline_sync_user ON offline_sync_events(user_id, occurred_at DESC);
CREATE INDEX IF NOT EXISTS idx_material_containers_code ON material_containers(container_code);
CREATE INDEX IF NOT EXISTS idx_material_scan_logs_batch ON material_scan_logs(batch_id, scan_timestamp DESC);
CREATE INDEX IF NOT EXISTS idx_equipment_assets_code ON equipment_assets(asset_code);
CREATE INDEX IF NOT EXISTS idx_equipment_maintenance_asset ON equipment_maintenance_logs(equipment_id, performed_at DESC);
CREATE INDEX IF NOT EXISTS idx_batch_corrections_batch ON batch_corrections(batch_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_qc_tests_batch ON qc_tests(batch_id, tested_at DESC);
CREATE INDEX IF NOT EXISTS idx_notifications_user_created ON notifications(user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_notifications_user_unread ON notifications(user_id, is_read, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_push_subscriptions_user ON push_subscriptions(user_id);
CREATE UNIQUE INDEX IF NOT EXISTS idx_conversations_direct_key ON conversations(direct_key);
CREATE INDEX IF NOT EXISTS idx_conversations_updated_at ON conversations(updated_at DESC);
CREATE INDEX IF NOT EXISTS idx_conversation_participants_user ON conversation_participants(user_id, conversation_id);
CREATE INDEX IF NOT EXISTS idx_messages_conversation_created ON messages(conversation_id, created_at DESC);
