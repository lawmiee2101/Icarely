USE icarely;

-- test data for results, fail yung to6, t13, t30
INSERT INTO SCHEDULE_TABLE (schedule_id, doctor_id, session_date, start_time, end_time, max_patients) VALUES (3, 1, '2026-12-15', '08:00', '12:00', 1);
INSERT INTO APPOINTMENT_TABLE (appointment_id, schedule_id, patient_id) VALUES (5, 3, 2);
INSERT INTO PATIENT_TABLE (patient_id, user_id, full_name, birth_date, sex, contact_no) VALUES (5, NULL, 'Dan Uy', '1970-01-01', 'M', '09170000005');
INSERT INTO APPOINTMENT_TABLE (appointment_id, schedule_id, patient_id) VALUES (7, 1, 5);

-- T01 Register new patient
INSERT INTO USER_TABLE (user_id, username, password_hash, email, role) VALUES (5, 'pat2', 'hash123', 'pat2@icarely.ph', 'patient');

-- T02 Duplicate username
INSERT INTO USER_TABLE (username, password_hash, email, role) VALUES ('pat1', 'hash123', 'x@icarely.ph', 'patient');

-- T03 Invalid role
INSERT INTO USER_TABLE (username, password_hash, email, role) VALUES ('nurse1', 'hash123', 'n@icarely.ph', 'nurse');

-- T04 Book open session
INSERT INTO APPOINTMENT_TABLE (appointment_id, schedule_id, patient_id) VALUES (4, 2, 1);

-- T05 Double booking
INSERT INTO APPOINTMENT_TABLE (schedule_id, patient_id) VALUES (2, 1);

-- T06 Book full session
INSERT INTO APPOINTMENT_TABLE (schedule_id, patient_id) VALUES (3, 3);

-- T07 Invalid appointment status
UPDATE APPOINTMENT_TABLE SET status = 'pending' WHERE appointment_id = 1;

-- T08 Reschedule appointment
UPDATE APPOINTMENT_TABLE SET schedule_id = 2 WHERE appointment_id = 3;

-- T09 Cancel appointment
UPDATE APPOINTMENT_TABLE SET status = 'cancelled' WHERE appointment_id = 3;

-- T10 Register walk-in patient
INSERT INTO PATIENT_TABLE (patient_id, user_id, full_name, birth_date, sex, contact_no) VALUES (6, NULL, 'Eva Tan', '1995-03-15', 'F', '09170000006');

-- T11 Issue queue ticket
INSERT INTO QUEUE_TICKET_TABLE (appointment_id, queue_no) VALUES (4, 1);

-- T12 Second ticket, same appointment
INSERT INTO QUEUE_TICKET_TABLE (appointment_id, queue_no) VALUES (4, 2);

-- T13 Duplicate queue number
INSERT INTO QUEUE_TICKET_TABLE (appointment_id, queue_no) VALUES (7, 1);

-- T14 Queue number zero
UPDATE QUEUE_TICKET_TABLE SET queue_no = 0 WHERE ticket_id = 1;

-- T15 Invalid queue status
UPDATE QUEUE_TICKET_TABLE SET queue_status = 'skipped' WHERE ticket_id = 1;

-- T16 End before start
INSERT INTO SCHEDULE_TABLE (doctor_id, session_date, start_time, end_time, max_patients) VALUES (1, '2026-12-16', '12:00', '08:00', 5);

-- T17 Zero patient slots
INSERT INTO SCHEDULE_TABLE (doctor_id, session_date, start_time, end_time, max_patients) VALUES (1, '2026-12-16', '08:00', '12:00', 0);

-- T18 Record consultation
INSERT INTO CONSULTATION_TABLE (consultation_id, appointment_id, doctor_id, chief_complaint) VALUES (2, 2, 1, 'Cough');

-- T19 Second consultation, same appointment
INSERT INTO CONSULTATION_TABLE (appointment_id, doctor_id, chief_complaint) VALUES (1, 1, 'Headache');

-- T20 Prescribe quantity zero
INSERT INTO PRESCRIPTION_ITEM_TABLE (prescription_id, medicine_id, dosage, frequency, duration_days, quantity) VALUES (1, 2, '1 capsule', '2 times a day', 7, 0);

-- T21 Unknown medicine
INSERT INTO PRESCRIPTION_ITEM_TABLE (prescription_id, medicine_id, dosage, frequency, duration_days, quantity) VALUES (1, 9999, '1 tablet', '1 time a day', 3, 3);

-- T22 Invalid lab status
INSERT INTO LAB_REQUEST_TABLE (consultation_id, test_name, lab_status) VALUES (1, 'Urinalysis', 'sent');

-- T23 Deactivate staff account
UPDATE USER_TABLE SET account_status = 'inactive' WHERE user_id = 2;

-- T24 Delete linked doctor user
DELETE FROM USER_TABLE WHERE user_id = 3;

-- T25 Negative service price
UPDATE SERVICE_TABLE SET price = -1 WHERE service_id = 1;

-- T26 Log for unknown user
INSERT INTO ACTIVITY_LOG_TABLE (user_id, action, table_name) VALUES (9999, 'login', 'USER_TABLE');

-- T27 Bill line without source
INSERT INTO BILL_ITEM_TABLE (bill_id, description, quantity, unit_price, subtotal) VALUES (1, 'Misc', 1, 10.00, 10.00);

-- T28 Invalid payment method
INSERT INTO PAYMENT_TABLE (bill_id, amount_paid, payment_method) VALUES (1, 100.00, 'crypto');

-- T29 Negative stock
UPDATE INVENTORY_ITEM_TABLE SET qty_on_hand = -5 WHERE item_id = 2;

-- T30 Stock-out updates stock, need ng update
INSERT INTO BILL_ITEM_TABLE (bill_item_id, bill_id, item_id, description, quantity, unit_price, subtotal) VALUES (3, 1, 2, 'Surgical gloves', 2, 200.00, 400.00);
INSERT INTO STOCK_TRANSACTION_TABLE (item_id, bill_item_id, recorded_by, txn_type, quantity) VALUES (2, 3, 2, 'stock-out', -2);
SELECT qty_on_hand FROM INVENTORY_ITEM_TABLE WHERE item_id = 2;