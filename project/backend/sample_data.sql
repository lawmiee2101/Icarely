-- =============================================================================
-- iCarely Sample Seed Data (Consistent across all 20 tables)
-- Demo password for all seeded users: password123 (auto-upgraded to scrypt on login)
-- =============================================================================

USE icarely;

-- Users
INSERT INTO USER_TABLE (user_id, username, password_hash, email, role, account_status, created_at) VALUES
  (1, 'admin1', 'ef92b778bafe771e89245b89ecbc08a44a4e166c06659911881f383d4473e94f', 'admin@icarely.ph', 'admin', 'active', '2026-12-09 13:59:05'),
  (2, 'recep1', 'ef92b778bafe771e89245b89ecbc08a44a4e166c06659911881f383d4473e94f', 'recep@icarely.ph', 'receptionist', 'active', '2026-12-09 13:59:05'),
  (3, 'doc1',   'ef92b778bafe771e89245b89ecbc08a44a4e166c06659911881f383d4473e94f', 'doc@icarely.ph',   'doctor', 'active', '2026-12-09 13:59:05'),
  (4, 'pat1',   'ef92b778bafe771e89245b89ecbc08a44a4e166c06659911881f383d4473e94f', 'pat@icarely.ph',   'patient', 'active', '2026-12-09 13:59:05'),
  (5, 'pat2',   'ef92b778bafe771e89245b89ecbc08a44a4e166c06659911881f383d4473e94f', 'pat2@icarely.ph',  'patient', 'active', '2026-12-09 14:06:39');

-- Activity Log
INSERT INTO ACTIVITY_LOG_TABLE (log_id, user_id, action, table_name, record_id, details, logged_at) VALUES
  (1, 2, 'ADD', 'QUEUE_TICKET_TABLE', 1, 'Checked in appointment #1 as Queue #1', '2026-12-09 13:59:21');

-- Notifications
INSERT INTO NOTIFICATION_TABLE (notification_id, user_id, title, message, channel, is_read, sent_at) VALUES
  (1, 4, 'Queue Update', 'You are number 1. Please proceed to the clinic.', 'in-app', FALSE, '2026-12-09 13:59:20');

-- Doctors
INSERT INTO DOCTOR_TABLE (doctor_id, user_id, full_name, specialization, license_no, contact_no) VALUES
  (1, 3, 'Dr. Maria Cruz', 'General Medicine', 'LIC-001', '09170000001');

-- Patients (including walk-ins with user_id = NULL)
INSERT INTO PATIENT_TABLE (patient_id, user_id, full_name, birth_date, sex, contact_no, address, allergies) VALUES
  (1, 4,    'Ana Reyes',      '1990-05-01', 'F', '09170000002', 'Quezon City', 'Penicillin'),
  (2, NULL, 'Ben Santos',     '1985-02-11', 'M', '09170000003', 'Manila',      NULL),
  (3, NULL, 'Carla Lim',      '2000-09-21', 'F', '09170000004', 'Pasig',       NULL),
  (4, 5,    'Dan Uy',         '1970-01-01', 'M', '09170000005', 'Makati',      NULL),
  (5, NULL, 'Eva Tan',        '1995-03-15', 'F', '09170000006', 'Taguig',      NULL),
  (6, NULL, 'Juan Dela Cruz', '1995-06-15', 'M', '09171234567', 'Manila',      NULL);

-- Schedules
INSERT INTO SCHEDULE_TABLE (schedule_id, doctor_id, session_date, start_time, end_time, max_patients, avg_consult_minutes) VALUES
  (1, 1, '2026-12-14', '08:00:00', '12:00:00', 10, 15),
  (2, 1, '2026-12-14', '13:00:00', '17:00:00', 10, 15),
  (3, 1, '2026-12-15', '08:00:00', '12:00:00', 1,  15);

-- Appointments (unique per schedule_id + patient_id, respecting max_patients)
INSERT INTO APPOINTMENT_TABLE (appointment_id, schedule_id, patient_id, booked_at, status) VALUES
  (1, 1, 1, '2026-12-09 13:59:08', 'checked-in'),
  (2, 1, 2, '2026-12-09 13:59:08', 'checked-in'),
  (3, 2, 3, '2026-12-09 13:59:08', 'cancelled'),
  (4, 2, 1, '2026-12-09 14:07:34', 'checked-in'),
  (5, 3, 2, '2026-12-09 14:06:29', 'booked'),
  (6, 1, 4, '2026-12-09 14:06:30', 'checked-in'),
  (7, 1, 6, '2026-12-09 15:13:16', 'booked');

-- Queue Tickets (unique sequential queue_no per schedule_id)
INSERT INTO QUEUE_TICKET_TABLE (ticket_id, appointment_id, queue_no, checked_in_at, queue_status) VALUES
  (1, 1, 1, '2026-12-09 13:59:09', 'serving'),
  (2, 2, 2, '2026-12-09 13:59:09', 'waiting'),
  (3, 6, 3, '2026-12-09 14:08:28', 'waiting'),
  (4, 4, 1, '2026-12-09 14:08:14', 'waiting');

-- Consultations
INSERT INTO CONSULTATION_TABLE (consultation_id, appointment_id, doctor_id, chief_complaint, blood_pressure, temperature, weight_kg, diagnosis, doctor_notes, consulted_at) VALUES
  (1, 1, 1, 'Fever for 3 days', '120/80', 38.5, 58.00, 'Viral infection', 'Advised hydration and rest.', '2026-12-09 13:59:13');

-- Lab Requests
INSERT INTO LAB_REQUEST_TABLE (lab_request_id, consultation_id, test_name, lab_status, result_summary, result_file, requested_at, completed_at) VALUES
  (1, 1, 'CBC', 'requested', NULL, NULL, '2026-12-09 13:59:15', NULL);

-- Medicines
INSERT INTO MEDICINE_TABLE (medicine_id, generic_name, brand_name, dosage_form, strength) VALUES
  (1, 'Paracetamol', 'Biogesic', 'tablet',  '500 mg'),
  (2, 'Amoxicillin', NULL,       'capsule', '500 mg');

-- Prescriptions & Items
INSERT INTO PRESCRIPTION_TABLE (prescription_id, consultation_id, issued_at, instructions) VALUES
  (1, 1, '2026-12-09 13:59:14', 'Drink plenty of water.');

INSERT INTO PRESCRIPTION_ITEM_TABLE (rx_item_id, prescription_id, medicine_id, dosage, frequency, duration_days, quantity) VALUES
  (1, 1, 1, '1 tablet', '3 times a day', 3, 9);

-- Services
INSERT INTO SERVICE_TABLE (service_id, service_name, description, price, is_active) VALUES
  (1, 'Consultation', 'Outpatient medical consultation', 500.00, TRUE),
  (2, 'CBC Lab Test', 'Complete Blood Count',            350.00, TRUE);

-- Suppliers
INSERT INTO SUPPLIER_TABLE (supplier_id, supplier_name, contact_person, contact_no, email, address) VALUES
  (1, 'MedSupply Inc.', 'Carlos Mendoza', '0281234567', 'orders@medsupply.ph', 'Manila');

-- Inventory Items (qty_on_hand matches stock transactions below: 100-9=91, 20-2=18)
INSERT INTO INVENTORY_ITEM_TABLE (item_id, medicine_id, item_name, category, unit, qty_on_hand, unit_cost, storage_location) VALUES
  (1, 1,    'Paracetamol 500 mg', 'medicine', 'tablet', 91, 2.50,   'Cabinet A1'),
  (2, NULL, 'Surgical gloves',    'supply',   'box',    18, 150.00, 'Shelf B2');

-- Billing (subtotal = 500 + 45 + 400 = 945.00)
INSERT INTO BILLING_TABLE (bill_id, appointment_id, subtotal, discount, total_amount, bill_status, issued_at) VALUES
  (1, 1, 945.00, 0.00, 945.00, 'paid', '2026-12-09 13:59:16');

-- Payments
INSERT INTO PAYMENT_TABLE (payment_id, bill_id, amount_paid, payment_method, reference_no, paid_at) VALUES
  (1, 1, 945.00, 'cash', NULL, '2026-12-09 13:59:19');

-- Bill Items
INSERT INTO BILL_ITEM_TABLE (bill_item_id, bill_id, service_id, item_id, description, quantity, unit_price, subtotal) VALUES
  (1, 1, 1,    NULL, 'Consultation',       1, 500.00, 500.00),
  (2, 1, NULL, 1,    'Paracetamol 500 mg', 9, 5.00,   45.00),
  (3, 1, NULL, 2,    'Surgical gloves',    2, 200.00, 400.00);

-- Stock Transactions
INSERT INTO STOCK_TRANSACTION_TABLE (txn_id, item_id, supplier_id, bill_item_id, recorded_by, txn_type, quantity, expiry_date, txn_date, remarks) VALUES
  (1, 1, 1,    NULL, 2, 'stock-in',  100, '2028-06-30', '2026-12-09 13:59:19', 'Initial delivery'),
  (2, 1, NULL, 2,    2, 'stock-out', -9,  NULL,         '2026-12-09 13:59:19', 'Billed on invoice #1'),
  (3, 2, 1,    NULL, 2, 'stock-in',  20,  '2028-12-31', '2026-12-09 13:59:19', 'Initial delivery'),
  (4, 2, NULL, 3,    2, 'stock-out', -2,  NULL,         '2026-12-09 14:09:46', 'Billed on invoice #1');
