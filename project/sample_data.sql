USE icarely;

-- user
INSERT INTO USER_TABLE (user_id, username, password_hash, email, role, account_status, created_at) VALUES (1, 'admin1', 'ef92b778bafe771e89245b89ecbc08a44a4e166c06659911881f383d4473e94f', 'admin@icarely.ph', 'admin', 'active', '2026-12-09 13:59:05');
INSERT INTO USER_TABLE (user_id, username, password_hash, email, role, account_status, created_at) VALUES (2, 'recep1', 'ef92b778bafe771e89245b89ecbc08a44a4e166c06659911881f383d4473e94f', 'recep@icarely.ph', 'receptionist', 'active', '2026-12-09 13:59:05');
INSERT INTO USER_TABLE (user_id, username, password_hash, email, role, account_status, created_at) VALUES (3, 'doc1', 'ef92b778bafe771e89245b89ecbc08a44a4e166c06659911881f383d4473e94f', 'doc@icarely.ph', 'doctor', 'active', '2026-12-09 13:59:05');
INSERT INTO USER_TABLE (user_id, username, password_hash, email, role, account_status, created_at) VALUES (4, 'pat1', 'ef92b778bafe771e89245b89ecbc08a44a4e166c06659911881f383d4473e94f', 'pat@icarely.ph', 'patient', 'active', '2026-12-09 13:59:05');
INSERT INTO USER_TABLE (user_id, username, password_hash, email, role, account_status, created_at) VALUES (5, 'pat2', 'ef92b778bafe771e89245b89ecbc08a44a4e166c06659911881f383d4473e94f', 'pat2@icarely.ph', 'patient', 'active', '2026-12-09 14:06:39');

-- activity_log
INSERT INTO ACTIVITY_LOG_TABLE (log_id, user_id, action, table_name, record_id, details, logged_at) VALUES (1, 2, 'check-in', 'QUEUE_TICKET_TABLE', 1, NULL, '2026-12-09 13:59:21');

-- notification
INSERT INTO NOTIFICATION_TABLE (notification_id, user_id, title, message, channel, is_read, sent_at) VALUES (1, 4, 'Queue Update', 'You are number 1. Please proceed to the clinic.', 'in-app', 0, '2026-12-09 13:59:20');

-- doctor
INSERT INTO DOCTOR_TABLE (doctor_id, user_id, full_name, specialization, license_no, contact_no) VALUES (1, 3, 'Dr. Maria Cruz', 'General Medicine', 'LIC-001', '09170000001');

-- patient
INSERT INTO PATIENT_TABLE (patient_id, user_id, full_name, birth_date, sex, contact_no, address, allergies) VALUES (1, 4, 'Ana Reyes', '1990-05-01', 'F', '09170000002', NULL, NULL);
INSERT INTO PATIENT_TABLE (patient_id, user_id, full_name, birth_date, sex, contact_no, address, allergies) VALUES (2, NULL, 'Ben Santos', '1985-02-11', 'M', '09170000003', NULL, NULL);
INSERT INTO PATIENT_TABLE (patient_id, user_id, full_name, birth_date, sex, contact_no, address, allergies) VALUES (3, NULL, 'Carla Lim', '2000-09-21', 'F', '09170000004', NULL, NULL);
INSERT INTO PATIENT_TABLE (patient_id, user_id, full_name, birth_date, sex, contact_no, address, allergies) VALUES (5, NULL, 'Dan Uy', '1970-01-01', 'M', '09170000005', NULL, NULL);
INSERT INTO PATIENT_TABLE (patient_id, user_id, full_name, birth_date, sex, contact_no, address, allergies) VALUES (6, NULL, 'Eva Tan', '1995-03-15', 'F', '09170000006', NULL, NULL);
INSERT INTO PATIENT_TABLE (patient_id, user_id, full_name, birth_date, sex, contact_no, address, allergies) VALUES (30001, NULL, ' Juan Dela Cruz', '1995-06-15', 'M', ' 09171234567', ' Manila', '');
INSERT INTO PATIENT_TABLE (patient_id, user_id, full_name, birth_date, sex, contact_no, address, allergies) VALUES (30002, NULL, ' Juan Dela Cruz', '1995-06-15', 'M', '09171234567', ' Manila', '');

-- schedule
INSERT INTO SCHEDULE_TABLE (schedule_id, doctor_id, session_date, start_time, end_time, max_patients, avg_consult_minutes) VALUES (1, 1, '2026-12-14', '08:00:00', '12:00:00', 10, 15);
INSERT INTO SCHEDULE_TABLE (schedule_id, doctor_id, session_date, start_time, end_time, max_patients, avg_consult_minutes) VALUES (2, 1, '2026-12-14', '13:00:00', '17:00:00', 10, 15);
INSERT INTO SCHEDULE_TABLE (schedule_id, doctor_id, session_date, start_time, end_time, max_patients, avg_consult_minutes) VALUES (3, 1, '2026-12-15', '08:00:00', '12:00:00', 1, 15);

-- appointment
INSERT INTO APPOINTMENT_TABLE (appointment_id, schedule_id, patient_id, booked_at, status) VALUES (1, 1, 1, '2026-12-09 13:59:08', 'checked-in');
INSERT INTO APPOINTMENT_TABLE (appointment_id, schedule_id, patient_id, booked_at, status) VALUES (2, 1, 2, '2026-12-09 13:59:08', 'checked-in');
INSERT INTO APPOINTMENT_TABLE (appointment_id, schedule_id, patient_id, booked_at, status) VALUES (3, 2, 3, '2026-12-09 13:59:08', 'cancelled');
INSERT INTO APPOINTMENT_TABLE (appointment_id, schedule_id, patient_id, booked_at, status) VALUES (4, 2, 1, '2026-12-09 14:07:34', 'booked');
INSERT INTO APPOINTMENT_TABLE (appointment_id, schedule_id, patient_id, booked_at, status) VALUES (5, 3, 2, '2026-12-09 14:06:29', 'booked');
INSERT INTO APPOINTMENT_TABLE (appointment_id, schedule_id, patient_id, booked_at, status) VALUES (7, 1, 5, '2026-12-09 14:06:30', 'booked');
INSERT INTO APPOINTMENT_TABLE (appointment_id, schedule_id, patient_id, booked_at, status) VALUES (9, 3, 3, '2026-12-09 14:07:47', 'booked');
INSERT INTO APPOINTMENT_TABLE (appointment_id, schedule_id, patient_id, booked_at, status) VALUES (30001, 1, 30001, '2026-12-09 15:13:16', 'booked');
INSERT INTO APPOINTMENT_TABLE (appointment_id, schedule_id, patient_id, booked_at, status) VALUES (30002, 1, 30002, '2026-12-09 15:22:17', 'booked');

-- queue_ticket
INSERT INTO QUEUE_TICKET_TABLE (ticket_id, appointment_id, queue_no, checked_in_at, queue_status) VALUES (1, 1, 1, '2026-12-09 13:59:09', 'waiting');
INSERT INTO QUEUE_TICKET_TABLE (ticket_id, appointment_id, queue_no, checked_in_at, queue_status) VALUES (2, 2, 2, '2026-12-09 13:59:09', 'waiting');
INSERT INTO QUEUE_TICKET_TABLE (ticket_id, appointment_id, queue_no, checked_in_at, queue_status) VALUES (3, 4, 1, '2026-12-09 14:08:14', 'waiting');
INSERT INTO QUEUE_TICKET_TABLE (ticket_id, appointment_id, queue_no, checked_in_at, queue_status) VALUES (5, 7, 1, '2026-12-09 14:08:28', 'waiting');

-- consultation
INSERT INTO CONSULTATION_TABLE (consultation_id, appointment_id, doctor_id, chief_complaint, blood_pressure, temperature, weight_kg, diagnosis, doctor_notes, consulted_at) VALUES (1, 1, 1, 'Fever for 3 days', NULL, 38.5, NULL, 'Viral infection', NULL, '2026-12-09 13:59:13');

-- lab_request
INSERT INTO LAB_REQUEST_TABLE (lab_request_id, consultation_id, test_name, lab_status, result_summary, result_file, requested_at, completed_at) VALUES (1, 1, 'CBC', 'requested', NULL, NULL, '2026-12-09 13:59:15', NULL);

-- medicine
INSERT INTO MEDICINE_TABLE (medicine_id, generic_name, brand_name, dosage_form, strength) VALUES (1, 'Paracetamol', 'Biogesic', 'tablet', '500 mg');
INSERT INTO MEDICINE_TABLE (medicine_id, generic_name, brand_name, dosage_form, strength) VALUES (2, 'Amoxicillin', NULL, 'capsule', '500 mg');

-- prescription
INSERT INTO PRESCRIPTION_TABLE (prescription_id, consultation_id, issued_at, instructions) VALUES (1, 1, '2026-12-09 13:59:14', 'Drink plenty of water.');

-- prescription_item
INSERT INTO PRESCRIPTION_ITEM_TABLE (rx_item_id, prescription_id, medicine_id, dosage, frequency, duration_days, quantity) VALUES (1, 1, 1, '1 tablet', '3 times a day', 3, 9);

-- service
INSERT INTO SERVICE_TABLE (service_id, service_name, description, price, is_active) VALUES (1, 'Consultation', NULL, 500.00, 1);
INSERT INTO SERVICE_TABLE (service_id, service_name, description, price, is_active) VALUES (2, 'CBC Lab Test', NULL, 350.00, 1);

-- supplier
INSERT INTO SUPPLIER_TABLE (supplier_id, supplier_name, contact_person, contact_no, email, address) VALUES (1, 'MedSupply Inc.', NULL, '0281234567', NULL, NULL);

-- inventory_item
INSERT INTO INVENTORY_ITEM_TABLE (item_id, medicine_id, item_name, category, unit, qty_on_hand, unit_cost, storage_location) VALUES (1, 1, 'Paracetamol 500 mg', 'medicine', 'tablet', 91, 2.50, NULL);
INSERT INTO INVENTORY_ITEM_TABLE (item_id, medicine_id, item_name, category, unit, qty_on_hand, unit_cost, storage_location) VALUES (2, NULL, 'Surgical gloves', 'supply', 'box', 20, 150.00, NULL);

-- billing
INSERT INTO BILLING_TABLE (bill_id, appointment_id, subtotal, discount, total_amount, bill_status, issued_at) VALUES (1, 1, 545.00, 0.00, 545.00, 'paid', '2026-12-09 13:59:16');

-- payment
INSERT INTO PAYMENT_TABLE (payment_id, bill_id, amount_paid, payment_method, reference_no, paid_at) VALUES (1, 1, 545.00, 'cash', NULL, '2026-12-09 13:59:19');

-- bill_item
INSERT INTO BILL_ITEM_TABLE (bill_item_id, bill_id, service_id, item_id, description, quantity, unit_price, subtotal) VALUES (1, 1, 1, NULL, 'Consultation', 1, 500.00, 500.00);
INSERT INTO BILL_ITEM_TABLE (bill_item_id, bill_id, service_id, item_id, description, quantity, unit_price, subtotal) VALUES (2, 1, NULL, 1, 'Paracetamol 500 mg', 9, 5.00, 45.00);
INSERT INTO BILL_ITEM_TABLE (bill_item_id, bill_id, service_id, item_id, description, quantity, unit_price, subtotal) VALUES (3, 1, NULL, 2, 'Surgical gloves', 2, 200.00, 400.00);

-- stock_transaction
INSERT INTO STOCK_TRANSACTION_TABLE (txn_id, item_id, supplier_id, bill_item_id, recorded_by, txn_type, quantity, expiry_date, txn_date, remarks) VALUES (1, 1, 1, NULL, 2, 'stock-in', 100, '2028-06-30', '2026-12-09 13:59:19', NULL);
INSERT INTO STOCK_TRANSACTION_TABLE (txn_id, item_id, supplier_id, bill_item_id, recorded_by, txn_type, quantity, expiry_date, txn_date, remarks) VALUES (2, 1, NULL, 2, 2, 'stock-out', -9, NULL, '2026-12-09 13:59:19', NULL);
INSERT INTO STOCK_TRANSACTION_TABLE (txn_id, item_id, supplier_id, bill_item_id, recorded_by, txn_type, quantity, expiry_date, txn_date, remarks) VALUES (3, 2, NULL, 3, 2, 'stock-out', -2, NULL, '2026-12-09 14:09:46', NULL);
INSERT INTO STOCK_TRANSACTION_TABLE (txn_id, item_id, supplier_id, bill_item_id, recorded_by, txn_type, quantity, expiry_date, txn_date, remarks) VALUES (4, 2, NULL, 3, 2, 'stock-out', -2, NULL, '2026-12-09 14:11:14', NULL);
