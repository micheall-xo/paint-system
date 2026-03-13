BEGIN;

INSERT INTO users (id, email, password_hash, role, first_name, last_name, phone)
VALUES
  ('11111111-1111-1111-1111-111111111111', 'admin@paint.local', '$2a$10$7EqJtq98hPqEX7fNZaFWoO/1/0Jm2R4KZ5i8Qh7bP7k6Z4n7H3Y0K', 'admin', 'Admin', 'User', '555-0100'),
  ('22222222-2222-2222-2222-222222222222', 'manager@paint.local', '$2a$10$7EqJtq98hPqEX7fNZaFWoO/1/0Jm2R4KZ5i8Qh7bP7k6Z4n7H3Y0K', 'manager', 'Mia', 'Manager', '555-0101'),
  ('33333333-3333-3333-3333-333333333333', 'worker@paint.local', '$2a$10$7EqJtq98hPqEX7fNZaFWoO/1/0Jm2R4KZ5i8Qh7bP7k6Z4n7H3Y0K', 'worker', 'Will', 'Worker', '555-0102'),
  ('44444444-4444-4444-4444-444444444444', 'customer@paint.local', '$2a$10$7EqJtq98hPqEX7fNZaFWoO/1/0Jm2R4KZ5i8Qh7bP7k6Z4n7H3Y0K', 'customer', 'Cora', 'Customer', '555-0103')
ON CONFLICT (id) DO NOTHING;

INSERT INTO paint_products (id, sku, name, color_code, unit_price, unit_size, category, description)
VALUES
  ('aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'PAINT-RED-1L', 'Crimson Red 1L', 'CR-001', 24.99, '1L', 'interior', 'Rich red interior paint.'),
  ('bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'PAINT-BLUE-1L', 'Ocean Blue 1L', 'OB-110', 26.50, '1L', 'interior', 'Deep ocean blue finish.'),
  ('cccccccc-cccc-cccc-cccc-cccccccccccc', 'PAINT-WHITE-5L', 'Bright White 5L', 'BW-500', 68.00, '5L', 'exterior', 'Weather resistant white paint.'),
  ('dddddddd-dddd-dddd-dddd-dddddddddddd', 'PRIMER-BASE-5L', 'Ultra Primer 5L', 'PR-500', 72.00, '5L', 'primer', 'High adhesion primer base.')
ON CONFLICT (id) DO NOTHING;

INSERT INTO paint_formulas (id, formula_code, name, ingredients, notes, created_by)
VALUES
  (
    'abababab-abab-abab-abab-abababababab',
    'FORM-RED-BASE',
    'Red Base Formula',
    '[
      {"materialId":"14141414-1414-1414-1414-141414141414","quantity":45,"unit":"kg"},
      {"materialId":"15151515-1515-1515-1515-151515151515","quantity":30,"unit":"kg"},
      {"materialId":"16161616-1616-1616-1616-161616161616","quantity":120,"unit":"L"}
    ]'::jsonb,
    'Primary interior red formula',
    '22222222-2222-2222-2222-222222222222'
  ),
  (
    'cdcdcdcd-cdcd-cdcd-cdcd-cdcdcdcdcdcd',
    'FORM-BLUE-BASE',
    'Blue Base Formula',
    '[
      {"materialId":"14141414-1414-1414-1414-141414141414","quantity":32,"unit":"kg"},
      {"materialId":"15151515-1515-1515-1515-151515151515","quantity":28,"unit":"kg"},
      {"materialId":"16161616-1616-1616-1616-161616161616","quantity":100,"unit":"L"}
    ]'::jsonb,
    'Primary interior blue formula',
    '22222222-2222-2222-2222-222222222222'
  )
ON CONFLICT (id) DO NOTHING;

INSERT INTO production_batches (id, batch_number, product_id, formula_id, quantity, production_date, expiry_date, assigned_worker_id, status)
VALUES
  ('eeeeeeee-eeee-eeee-eeee-eeeeeeeeeeee', 'BATCH-RED-001', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'abababab-abab-abab-abab-abababababab', 120, CURRENT_DATE - INTERVAL '4 days', CURRENT_DATE + INTERVAL '365 days', '33333333-3333-3333-3333-333333333333', 'completed'),
  ('ffffffff-ffff-ffff-ffff-ffffffffffff', 'BATCH-BLU-001', 'bbbbbbbb-bbbb-bbbb-bbbb-bbbbbbbbbbbb', 'cdcdcdcd-cdcd-cdcd-cdcd-cdcdcdcdcdcd', 90, CURRENT_DATE - INTERVAL '2 days', CURRENT_DATE + INTERVAL '365 days', '33333333-3333-3333-3333-333333333333', 'in_progress')
ON CONFLICT (id) DO NOTHING;

INSERT INTO tasks (id, title, description, assigned_to, assigned_by, batch_id, priority, due_date, status)
VALUES
  ('12121212-1212-1212-1212-121212121212', 'Mix batch ingredients', 'Mix pigments and binder', '33333333-3333-3333-3333-333333333333', '22222222-2222-2222-2222-222222222222', 'ffffffff-ffff-ffff-ffff-ffffffffffff', 'high', CURRENT_DATE + INTERVAL '1 day', 'in_progress'),
  ('13131313-1313-1313-1313-131313131313', 'QC sample check', 'Check viscosity and color accuracy', '33333333-3333-3333-3333-333333333333', '22222222-2222-2222-2222-222222222222', 'eeeeeeee-eeee-eeee-eeee-eeeeeeeeeeee', 'medium', CURRENT_DATE + INTERVAL '2 days', 'completed')
ON CONFLICT (id) DO NOTHING;

INSERT INTO materials (id, sku, name, material_type, unit, current_stock, reorder_level)
VALUES
  ('14141414-1414-1414-1414-141414141414', 'MAT-TIO2', 'Titanium Dioxide', 'pigment', 'kg', 520, 100),
  ('15151515-1515-1515-1515-151515151515', 'MAT-ACRB', 'Acrylic Binder', 'chemical', 'kg', 300, 80),
  ('16161616-1616-1616-1616-161616161616', 'MAT-WATR', 'Water Base', 'chemical', 'L', 1200, 300)
ON CONFLICT (id) DO NOTHING;

INSERT INTO material_containers (id, material_id, container_code, container_type, lot_number, initial_quantity, current_quantity, unit, created_by)
VALUES
  ('51515151-5151-5151-5151-515151515151', '14141414-1414-1414-1414-141414141414', 'QR-PIG-RED-001', 'pigment', 'LOT-PIG-001', 60, 60, 'kg', '22222222-2222-2222-2222-222222222222'),
  ('61616161-6161-6161-6161-616161616161', '15151515-1515-1515-1515-151515151515', 'QR-CHEM-BIND-001', 'chemical', 'LOT-CHEM-011', 50, 50, 'kg', '22222222-2222-2222-2222-222222222222'),
  ('71717171-7171-7171-7171-717171717171', '16161616-1616-1616-1616-161616161616', 'BAR-WATER-BASE-01', 'chemical', 'LOT-WAT-120', 200, 200, 'L', '22222222-2222-2222-2222-222222222222')
ON CONFLICT (id) DO NOTHING;

INSERT INTO batch_materials (batch_id, material_id, quantity_used, unit)
VALUES
  ('eeeeeeee-eeee-eeee-eeee-eeeeeeeeeeee', '14141414-1414-1414-1414-141414141414', 45, 'kg'),
  ('eeeeeeee-eeee-eeee-eeee-eeeeeeeeeeee', '15151515-1515-1515-1515-151515151515', 30, 'kg'),
  ('ffffffff-ffff-ffff-ffff-ffffffffffff', '16161616-1616-1616-1616-161616161616', 120, 'L')
ON CONFLICT DO NOTHING;

INSERT INTO orders (id, order_number, customer_id, total_amount, shipping_address, status)
VALUES
  ('17171717-1717-1717-1717-171717171717', 'ORD-TEST-001', '44444444-4444-4444-4444-444444444444', 119.97, '{"city":"Lagos","address":"12 Factory Lane","country":"NG"}', 'paid')
ON CONFLICT (id) DO NOTHING;

INSERT INTO order_items (order_id, product_id, batch_id, quantity, unit_price, subtotal)
VALUES
  ('17171717-1717-1717-1717-171717171717', 'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa', 'eeeeeeee-eeee-eeee-eeee-eeeeeeeeeeee', 2, 24.99, 49.98),
  ('17171717-1717-1717-1717-171717171717', 'cccccccc-cccc-cccc-cccc-cccccccccccc', NULL, 1, 68.00, 68.00)
ON CONFLICT DO NOTHING;

INSERT INTO payment_transactions (id, payment_intent_id, transaction_hash, user_id, order_id, amount, currency, status, payment_method)
VALUES
  ('18181818-1818-1818-1818-181818181818', 'pi_test_001', 'txhash-test-001', '44444444-4444-4444-4444-444444444444', '17171717-1717-1717-1717-171717171717', 119.97, 'USD', 'completed', 'card')
ON CONFLICT (id) DO NOTHING;

INSERT INTO nfc_tags (id, tag_uid, batch_id, registered_by)
VALUES
  ('19191919-1919-1919-1919-191919191919', 'NFC-TAG-RED-001', 'eeeeeeee-eeee-eeee-eeee-eeeeeeeeeeee', '33333333-3333-3333-3333-333333333333')
ON CONFLICT (id) DO NOTHING;

INSERT INTO ml_models (id, model_type, version, accuracy, model_path, model_format, signature_path, metadata_path, is_active)
VALUES
  ('20202020-2020-2020-2020-202020202020', 'quality_control', 'v0.2.0', 85.0,
   'ml-models/models/quality_control/model.json', 'json',
   'ml-models/models/quality_control/model_signature.json',
   'ml-models/models/quality_control/model_metadata.json', true),
  ('30303030-3030-3030-3030-303030303030', 'anomaly_detection', 'v0.2.0', 80.0,
   'ml-models/models/anomaly_detection/model.json', 'json',
   'ml-models/models/anomaly_detection/model_signature.json',
   'ml-models/models/anomaly_detection/model_metadata.json', true),
  ('40404040-4040-4040-4040-404040404040', 'demand_forecasting', 'v0.2.0', 78.0,
   'ml-models/models/demand_forecasting/model.json', 'json',
   'ml-models/models/demand_forecasting/model_signature.json',
   'ml-models/models/demand_forecasting/model_metadata.json', true)
ON CONFLICT (id) DO NOTHING;

INSERT INTO ml_predictions (batch_id, model_id, prediction, confidence, details)
VALUES
  ('eeeeeeee-eeee-eeee-eeee-eeeeeeeeeeee', '20202020-2020-2020-2020-202020202020', 'pass', 98.2, '{"notes":"Color match within tolerance"}')
ON CONFLICT DO NOTHING;

INSERT INTO ml_anomalies (batch_id, nfc_tag_id, anomaly_type, severity, detected_by_model_id, details)
VALUES
  ('ffffffff-ffff-ffff-ffff-ffffffffffff', NULL, 'viscosity_spike', 'medium', '20202020-2020-2020-2020-202020202020', '{"details":"Manual report from QC"}')
ON CONFLICT DO NOTHING;

INSERT INTO inventory_movements (batch_id, movement_type, quantity, scanned_by, notes)
VALUES
  ('eeeeeeee-eeee-eeee-eeee-eeeeeeeeeeee', 'in', 120, '33333333-3333-3333-3333-333333333333', 'Initial scan into inventory')
ON CONFLICT DO NOTHING;

INSERT INTO transaction_ledger (id, block_number, transaction_hash, entity_type, entity_id, action, data, created_by)
VALUES
  ('21212121-2121-2121-2121-212121212121', 1, 'ledgerhash-001', 'production_batches', 'eeeeeeee-eeee-eeee-eeee-eeeeeeeeeeee', 'batch_completed', '{"batchNumber":"BATCH-RED-001"}', '33333333-3333-3333-3333-333333333333')
ON CONFLICT (id) DO NOTHING;

INSERT INTO equipment_assets (id, asset_code, machine_name, machine_type, location, status, last_service_date, next_service_date, created_by)
VALUES
  ('81818181-8181-8181-8181-818181818181', 'EQ-MIXER-001', 'Mixer Unit 1', 'Mixer', 'Mixing Room', 'active', CURRENT_DATE - INTERVAL '10 days', CURRENT_DATE + INTERVAL '20 days', '22222222-2222-2222-2222-222222222222'),
  ('91919191-9191-9191-9191-919191919191', 'EQ-FILTER-002', 'Filter Press 2', 'Filter', 'Testing Area', 'maintenance_due', CURRENT_DATE - INTERVAL '45 days', CURRENT_DATE - INTERVAL '5 days', '22222222-2222-2222-2222-222222222222')
ON CONFLICT (id) DO NOTHING;

INSERT INTO equipment_maintenance_logs (id, equipment_id, performed_by, operation_type, description, performed_at, next_service_date, notes)
VALUES
  ('a1a1a1a1-a1a1-a1a1-a1a1-a1a1a1a1a1a1', '81818181-8181-8181-8181-818181818181', '33333333-3333-3333-3333-333333333333', 'lubrication', 'Lubricated mixer bearings and checked alignment.', NOW() - INTERVAL '10 days', CURRENT_DATE + INTERVAL '20 days', 'No issues found'),
  ('b2b2b2b2-b2b2-b2b2-b2b2-b2b2b2b2b2b2', '91919191-9191-9191-9191-919191919191', '33333333-3333-3333-3333-333333333333', 'filter_replacement', 'Replaced clogged filter cartridges.', NOW() - INTERVAL '45 days', CURRENT_DATE - INTERVAL '5 days', 'Needs follow-up inspection')
ON CONFLICT (id) DO NOTHING;

COMMIT;
