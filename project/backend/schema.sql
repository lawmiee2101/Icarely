-- =============================================================================
-- iCarely Clinic Appointment & Queue Management System
-- Relational Database Schema (TiDB Cloud Serverless / MySQL 8.0 compatible)
-- 20 Tables | Matches Fig. 1 Entity-Relationship Diagram of iCarely
-- =============================================================================

CREATE DATABASE IF NOT EXISTS icarely;
-- Ensure CHECK constraints are actively enforced in TiDB
SET GLOBAL tidb_enable_check_constraint = ON;
USE icarely;

-- =============================================================================
-- Group 1: Accounts & System
-- =============================================================================

CREATE TABLE USER_TABLE (
  user_id INT AUTO_INCREMENT PRIMARY KEY,
  username VARCHAR(50) NOT NULL UNIQUE,
  password_hash VARCHAR(255) NOT NULL,
  email VARCHAR(100) NOT NULL,
  role VARCHAR(15) NOT NULL,
  account_status VARCHAR(10) NOT NULL DEFAULT 'active',
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT chk_user_role CHECK (role IN ('admin', 'receptionist', 'doctor', 'patient')),
  CONSTRAINT chk_user_status CHECK (account_status IN ('active', 'inactive'))
);

CREATE TABLE ACTIVITY_LOG_TABLE (
  log_id INT AUTO_INCREMENT PRIMARY KEY,
  user_id INT NOT NULL,
  action VARCHAR(50) NOT NULL,
  table_name VARCHAR(50) NOT NULL,
  record_id INT,
  details VARCHAR(255),
  logged_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_activity_logged_at (logged_at),
  CONSTRAINT fk_activity_user FOREIGN KEY (user_id) REFERENCES USER_TABLE (user_id)
);

CREATE TABLE NOTIFICATION_TABLE (
  notification_id INT AUTO_INCREMENT PRIMARY KEY,
  user_id INT NOT NULL,
  title VARCHAR(100) NOT NULL,
  message VARCHAR(255) NOT NULL,
  channel VARCHAR(10) NOT NULL DEFAULT 'in-app',
  is_read BOOLEAN NOT NULL DEFAULT FALSE,
  sent_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_notification_user_read (user_id, is_read),
  CONSTRAINT fk_notification_user FOREIGN KEY (user_id) REFERENCES USER_TABLE (user_id),
  CONSTRAINT chk_channel CHECK (channel IN ('in-app', 'SMS', 'email'))
);

-- =============================================================================
-- Group 2: Booking & Queueing
-- =============================================================================

CREATE TABLE DOCTOR_TABLE (
  doctor_id INT AUTO_INCREMENT PRIMARY KEY,
  user_id INT NOT NULL UNIQUE,
  full_name VARCHAR(100) NOT NULL,
  specialization VARCHAR(50) NOT NULL,
  license_no VARCHAR(20) NOT NULL UNIQUE,
  contact_no VARCHAR(15) NOT NULL,
  CONSTRAINT fk_doctor_user FOREIGN KEY (user_id) REFERENCES USER_TABLE (user_id)
);

CREATE TABLE PATIENT_TABLE (
  patient_id INT AUTO_INCREMENT PRIMARY KEY,
  user_id INT UNIQUE, -- NULL allowed for unregistered walk-in patients
  full_name VARCHAR(100) NOT NULL,
  birth_date DATE NOT NULL,
  sex CHAR(1) NOT NULL,
  contact_no VARCHAR(15) NOT NULL,
  address VARCHAR(255),
  allergies VARCHAR(255),
  CONSTRAINT chk_patient_sex CHECK (sex IN ('M', 'F')),
  CONSTRAINT fk_patient_user FOREIGN KEY (user_id) REFERENCES USER_TABLE (user_id)
);

CREATE TABLE SCHEDULE_TABLE (
  schedule_id INT AUTO_INCREMENT PRIMARY KEY,
  doctor_id INT NOT NULL,
  session_date DATE NOT NULL,
  start_time TIME NOT NULL,
  end_time TIME NOT NULL,
  max_patients INT NOT NULL,
  avg_consult_minutes INT NOT NULL DEFAULT 15,
  INDEX idx_schedule_doctor_date (doctor_id, session_date),
  CONSTRAINT chk_schedule_times CHECK (end_time > start_time),
  CONSTRAINT chk_schedule_max CHECK (max_patients > 0),
  CONSTRAINT chk_schedule_avg CHECK (avg_consult_minutes > 0),
  CONSTRAINT fk_schedule_doctor FOREIGN KEY (doctor_id) REFERENCES DOCTOR_TABLE (doctor_id)
);

CREATE TABLE APPOINTMENT_TABLE (
  appointment_id INT AUTO_INCREMENT PRIMARY KEY,
  schedule_id INT NOT NULL,
  patient_id INT NOT NULL,
  booked_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  status VARCHAR(10) NOT NULL DEFAULT 'booked',
  INDEX idx_appointment_patient (patient_id),
  CONSTRAINT uq_appointment UNIQUE (schedule_id, patient_id),
  CONSTRAINT chk_appointment_status CHECK (status IN ('booked', 'checked-in', 'completed', 'cancelled', 'no-show')),
  CONSTRAINT fk_appointment_schedule FOREIGN KEY (schedule_id) REFERENCES SCHEDULE_TABLE (schedule_id),
  CONSTRAINT fk_appointment_patient FOREIGN KEY (patient_id) REFERENCES PATIENT_TABLE (patient_id)
);

CREATE TABLE QUEUE_TICKET_TABLE (
  ticket_id INT AUTO_INCREMENT PRIMARY KEY,
  appointment_id INT NOT NULL UNIQUE,
  queue_no INT NOT NULL,
  checked_in_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  queue_status VARCHAR(10) NOT NULL DEFAULT 'waiting',
  CONSTRAINT chk_queue_no CHECK (queue_no > 0),
  CONSTRAINT chk_queue_status CHECK (queue_status IN ('waiting', 'serving', 'done')),
  CONSTRAINT fk_queue_appointment FOREIGN KEY (appointment_id) REFERENCES APPOINTMENT_TABLE (appointment_id)
);

-- =============================================================================
-- Group 3: Clinical Visits
-- =============================================================================

CREATE TABLE CONSULTATION_TABLE (
  consultation_id INT AUTO_INCREMENT PRIMARY KEY,
  appointment_id INT NOT NULL UNIQUE,
  doctor_id INT NOT NULL,
  chief_complaint VARCHAR(255) NOT NULL,
  blood_pressure VARCHAR(10),
  temperature DECIMAL(4,1),
  weight_kg DECIMAL(5,2),
  diagnosis VARCHAR(255),
  doctor_notes TEXT,
  consulted_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_consultation_appointment FOREIGN KEY (appointment_id) REFERENCES APPOINTMENT_TABLE (appointment_id),
  CONSTRAINT fk_consultation_doctor FOREIGN KEY (doctor_id) REFERENCES DOCTOR_TABLE (doctor_id)
);

CREATE TABLE LAB_REQUEST_TABLE (
  lab_request_id INT AUTO_INCREMENT PRIMARY KEY,
  consultation_id INT NOT NULL,
  test_name VARCHAR(100) NOT NULL,
  lab_status VARCHAR(15) NOT NULL DEFAULT 'requested',
  result_summary VARCHAR(255),
  result_file VARCHAR(255),
  requested_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  completed_at DATETIME,
  CONSTRAINT chk_lab_status CHECK (lab_status IN ('requested', 'in progress', 'completed')),
  CONSTRAINT fk_lab_consultation FOREIGN KEY (consultation_id) REFERENCES CONSULTATION_TABLE (consultation_id)
);

CREATE TABLE MEDICINE_TABLE (
  medicine_id INT AUTO_INCREMENT PRIMARY KEY,
  generic_name VARCHAR(100) NOT NULL,
  brand_name VARCHAR(100),
  dosage_form VARCHAR(30) NOT NULL,
  strength VARCHAR(30) NOT NULL
);

CREATE TABLE PRESCRIPTION_TABLE (
  prescription_id INT AUTO_INCREMENT PRIMARY KEY,
  consultation_id INT NOT NULL UNIQUE,
  issued_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  instructions VARCHAR(255),
  CONSTRAINT fk_prescription_consultation FOREIGN KEY (consultation_id) REFERENCES CONSULTATION_TABLE (consultation_id)
);

CREATE TABLE PRESCRIPTION_ITEM_TABLE (
  rx_item_id INT AUTO_INCREMENT PRIMARY KEY,
  prescription_id INT NOT NULL,
  medicine_id INT NOT NULL,
  dosage VARCHAR(50) NOT NULL,
  frequency VARCHAR(50) NOT NULL,
  duration_days INT NOT NULL,
  quantity INT NOT NULL,
  CONSTRAINT chk_rx_duration CHECK (duration_days > 0),
  CONSTRAINT chk_rx_quantity CHECK (quantity > 0),
  CONSTRAINT fk_rx_item_prescription FOREIGN KEY (prescription_id) REFERENCES PRESCRIPTION_TABLE (prescription_id),
  CONSTRAINT fk_rx_item_medicine FOREIGN KEY (medicine_id) REFERENCES MEDICINE_TABLE (medicine_id)
);

-- =============================================================================
-- Group 4: Billing & Payments + Group 5: Storage & Inventory
-- =============================================================================

CREATE TABLE SERVICE_TABLE (
  service_id INT AUTO_INCREMENT PRIMARY KEY,
  service_name VARCHAR(100) NOT NULL,
  description VARCHAR(255),
  price DECIMAL(10,2) NOT NULL,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  CONSTRAINT chk_service_price CHECK (price >= 0)
);

CREATE TABLE SUPPLIER_TABLE (
  supplier_id INT AUTO_INCREMENT PRIMARY KEY,
  supplier_name VARCHAR(100) NOT NULL,
  contact_person VARCHAR(100),
  contact_no VARCHAR(15) NOT NULL,
  email VARCHAR(100),
  address VARCHAR(255)
);

CREATE TABLE INVENTORY_ITEM_TABLE (
  item_id INT AUTO_INCREMENT PRIMARY KEY,
  medicine_id INT,
  item_name VARCHAR(100) NOT NULL,
  category VARCHAR(30) NOT NULL,
  unit VARCHAR(20) NOT NULL,
  qty_on_hand INT NOT NULL DEFAULT 0,
  unit_cost DECIMAL(10,2) NOT NULL,
  storage_location VARCHAR(50),
  CONSTRAINT chk_inventory_category CHECK (category IN ('medicine', 'supply', 'equipment')),
  CONSTRAINT chk_inventory_qty CHECK (qty_on_hand >= 0),
  CONSTRAINT chk_inventory_cost CHECK (unit_cost >= 0),
  CONSTRAINT fk_inventory_medicine FOREIGN KEY (medicine_id) REFERENCES MEDICINE_TABLE (medicine_id)
);

CREATE TABLE BILLING_TABLE (
  bill_id INT AUTO_INCREMENT PRIMARY KEY,
  appointment_id INT NOT NULL UNIQUE,
  subtotal DECIMAL(10,2) NOT NULL,
  discount DECIMAL(10,2) NOT NULL DEFAULT 0.00,
  total_amount DECIMAL(10,2) NOT NULL,
  bill_status VARCHAR(10) NOT NULL DEFAULT 'unpaid',
  issued_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT chk_billing_amounts CHECK (
    subtotal >= 0 AND discount >= 0 AND discount <= subtotal AND total_amount = subtotal - discount
  ),
  CONSTRAINT chk_billing_status CHECK (bill_status IN ('unpaid', 'partial', 'paid')),
  CONSTRAINT fk_billing_appointment FOREIGN KEY (appointment_id) REFERENCES APPOINTMENT_TABLE (appointment_id)
);

CREATE TABLE PAYMENT_TABLE (
  payment_id INT AUTO_INCREMENT PRIMARY KEY,
  bill_id INT NOT NULL,
  amount_paid DECIMAL(10,2) NOT NULL,
  payment_method VARCHAR(15) NOT NULL,
  reference_no VARCHAR(50),
  paid_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT chk_payment_amount CHECK (amount_paid > 0),
  CONSTRAINT chk_payment_method CHECK (payment_method IN ('cash', 'GCash', 'card')),
  CONSTRAINT fk_payment_bill FOREIGN KEY (bill_id) REFERENCES BILLING_TABLE (bill_id)
);

CREATE TABLE BILL_ITEM_TABLE (
  bill_item_id INT AUTO_INCREMENT PRIMARY KEY,
  bill_id INT NOT NULL,
  service_id INT,
  item_id INT,
  description VARCHAR(255) NOT NULL,
  quantity INT NOT NULL,
  unit_price DECIMAL(10,2) NOT NULL,
  subtotal DECIMAL(10,2) NOT NULL,
  CONSTRAINT chk_bill_item_source CHECK (
    (service_id IS NOT NULL AND item_id IS NULL) OR (service_id IS NULL AND item_id IS NOT NULL)
  ),
  CONSTRAINT chk_bill_item_values CHECK (quantity > 0 AND unit_price >= 0 AND subtotal >= 0),
  CONSTRAINT fk_bill_item_bill FOREIGN KEY (bill_id) REFERENCES BILLING_TABLE (bill_id),
  CONSTRAINT fk_bill_item_service FOREIGN KEY (service_id) REFERENCES SERVICE_TABLE (service_id),
  CONSTRAINT fk_bill_item_inventory FOREIGN KEY (item_id) REFERENCES INVENTORY_ITEM_TABLE (item_id)
);

CREATE TABLE STOCK_TRANSACTION_TABLE (
  txn_id INT AUTO_INCREMENT PRIMARY KEY,
  item_id INT NOT NULL,
  supplier_id INT,
  bill_item_id INT,
  recorded_by INT NOT NULL,
  txn_type VARCHAR(10) NOT NULL,
  quantity INT NOT NULL,
  expiry_date DATE,
  txn_date DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  remarks VARCHAR(255),
  CONSTRAINT chk_stock_txn_type CHECK (txn_type IN ('stock-in', 'stock-out', 'adjustment')),
  CONSTRAINT chk_stock_txn_qty CHECK (quantity <> 0),
  CONSTRAINT fk_stock_txn_item FOREIGN KEY (item_id) REFERENCES INVENTORY_ITEM_TABLE (item_id),
  CONSTRAINT fk_stock_txn_supplier FOREIGN KEY (supplier_id) REFERENCES SUPPLIER_TABLE (supplier_id),
  CONSTRAINT fk_stock_txn_bill_item FOREIGN KEY (bill_item_id) REFERENCES BILL_ITEM_TABLE (bill_item_id),
  CONSTRAINT fk_stock_txn_user FOREIGN KEY (recorded_by) REFERENCES USER_TABLE (user_id)
);

SHOW TABLES;
