-- =============================================================================
-- iCarely Clinic Appointment & Queue Management System
-- Relational Database Schema (MySQL 8.0 / TiDB Cloud Serverless compatible)
-- 20 Tables | Matches Fig. 1 Entity-Relationship Diagram of iCarely
-- =============================================================================

SET NAMES utf8mb4;
SET FOREIGN_KEY_CHECKS = 0;

-- =============================================================================
-- Group 1: Accounts & System
-- =============================================================================

CREATE TABLE IF NOT EXISTS USER_TABLE (
    user_id        INT AUTO_INCREMENT PRIMARY KEY,
    username       VARCHAR(50)  NOT NULL UNIQUE,
    password_hash  VARCHAR(255) NOT NULL,
    email          VARCHAR(100) NOT NULL,
    role           VARCHAR(15)  NOT NULL,
    account_status VARCHAR(10)  NOT NULL DEFAULT 'active',
    created_at     DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT chk_user_role   CHECK (role IN ('admin', 'receptionist', 'doctor', 'patient')),
    CONSTRAINT chk_user_status CHECK (account_status IN ('active', 'inactive'))
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS ACTIVITY_LOG_TABLE (
    log_id     INT AUTO_INCREMENT PRIMARY KEY,
    user_id    INT          NOT NULL,
    action     VARCHAR(50)  NOT NULL,
    table_name VARCHAR(50)  NOT NULL,
    record_id  INT          NULL,
    details    VARCHAR(255) NULL,
    logged_at  DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
    INDEX idx_activity_user (user_id),
    INDEX idx_activity_logged_at (logged_at),
    CONSTRAINT fk_activity_user
        FOREIGN KEY (user_id) REFERENCES USER_TABLE (user_id)
        ON UPDATE CASCADE ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS NOTIFICATION_TABLE (
    notification_id INT AUTO_INCREMENT PRIMARY KEY,
    user_id         INT          NOT NULL,
    title           VARCHAR(100) NOT NULL,
    message         VARCHAR(255) NOT NULL,
    channel         VARCHAR(10)  NOT NULL DEFAULT 'in-app',
    is_read         BOOLEAN      NOT NULL DEFAULT FALSE,
    sent_at         DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
    INDEX idx_notification_user_read (user_id, is_read),
    CONSTRAINT chk_notification_channel CHECK (channel IN ('in-app', 'SMS', 'email')),
    CONSTRAINT fk_notification_user
        FOREIGN KEY (user_id) REFERENCES USER_TABLE (user_id)
        ON UPDATE CASCADE ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- =============================================================================
-- Group 2: Booking & Queueing
-- =============================================================================

CREATE TABLE IF NOT EXISTS DOCTOR_TABLE (
    doctor_id      INT AUTO_INCREMENT PRIMARY KEY,
    user_id        INT          NOT NULL UNIQUE,
    full_name      VARCHAR(100) NOT NULL,
    specialization VARCHAR(50)  NOT NULL,
    license_no     VARCHAR(20)  NOT NULL UNIQUE,
    contact_no     VARCHAR(15)  NOT NULL,
    CONSTRAINT fk_doctor_user
        FOREIGN KEY (user_id) REFERENCES USER_TABLE (user_id)
        ON UPDATE CASCADE ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS PATIENT_TABLE (
    patient_id INT AUTO_INCREMENT PRIMARY KEY,
    user_id    INT          NULL UNIQUE, -- NULL allowed for unregistered walk-in patients
    full_name  VARCHAR(100) NOT NULL,
    birth_date DATE         NOT NULL,
    sex        CHAR(1)      NOT NULL,
    contact_no VARCHAR(15)  NOT NULL,
    address    VARCHAR(255) NULL,
    allergies  VARCHAR(255) NULL,
    CONSTRAINT chk_patient_sex CHECK (sex IN ('M', 'F')),
    CONSTRAINT fk_patient_user
        FOREIGN KEY (user_id) REFERENCES USER_TABLE (user_id)
        ON UPDATE CASCADE ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS SCHEDULE_TABLE (
    schedule_id         INT AUTO_INCREMENT PRIMARY KEY,
    doctor_id           INT  NOT NULL,
    session_date        DATE NOT NULL,
    start_time          TIME NOT NULL,
    end_time            TIME NOT NULL,
    max_patients        INT  NOT NULL,
    avg_consult_minutes INT  NOT NULL DEFAULT 15,
    INDEX idx_schedule_doctor_date (doctor_id, session_date),
    CONSTRAINT chk_schedule_times CHECK (end_time > start_time),
    CONSTRAINT chk_schedule_max   CHECK (max_patients > 0),
    CONSTRAINT chk_schedule_avg   CHECK (avg_consult_minutes > 0),
    CONSTRAINT fk_schedule_doctor
        FOREIGN KEY (doctor_id) REFERENCES DOCTOR_TABLE (doctor_id)
        ON UPDATE CASCADE ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS APPOINTMENT_TABLE (
    appointment_id INT AUTO_INCREMENT PRIMARY KEY,
    schedule_id    INT         NOT NULL,
    patient_id     INT         NOT NULL,
    booked_at      DATETIME    NOT NULL DEFAULT CURRENT_TIMESTAMP,
    status         VARCHAR(10) NOT NULL DEFAULT 'booked',
    UNIQUE KEY uq_appointment_schedule_patient (schedule_id, patient_id),
    INDEX idx_appointment_patient (patient_id),
    CONSTRAINT chk_appointment_status
        CHECK (status IN ('booked', 'checked-in', 'completed', 'cancelled', 'no-show')),
    CONSTRAINT fk_appointment_schedule
        FOREIGN KEY (schedule_id) REFERENCES SCHEDULE_TABLE (schedule_id)
        ON UPDATE CASCADE ON DELETE RESTRICT,
    CONSTRAINT fk_appointment_patient
        FOREIGN KEY (patient_id) REFERENCES PATIENT_TABLE (patient_id)
        ON UPDATE CASCADE ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS QUEUE_TICKET_TABLE (
    ticket_id      INT AUTO_INCREMENT PRIMARY KEY,
    appointment_id INT         NOT NULL UNIQUE,
    queue_no       INT         NOT NULL,
    checked_in_at  DATETIME    NOT NULL DEFAULT CURRENT_TIMESTAMP,
    queue_status   VARCHAR(10) NOT NULL DEFAULT 'waiting',
    CONSTRAINT chk_queue_no     CHECK (queue_no > 0),
    CONSTRAINT chk_queue_status CHECK (queue_status IN ('waiting', 'serving', 'done')),
    CONSTRAINT fk_queue_appointment
        FOREIGN KEY (appointment_id) REFERENCES APPOINTMENT_TABLE (appointment_id)
        ON UPDATE CASCADE ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- =============================================================================
-- Group 3: Clinical Visits
-- =============================================================================

CREATE TABLE IF NOT EXISTS CONSULTATION_TABLE (
    consultation_id INT AUTO_INCREMENT PRIMARY KEY,
    appointment_id  INT          NOT NULL UNIQUE,
    doctor_id       INT          NOT NULL,
    chief_complaint VARCHAR(255) NOT NULL,
    blood_pressure  VARCHAR(10)  NULL,
    temperature     DECIMAL(4,1) NULL,
    weight_kg       DECIMAL(5,2) NULL,
    diagnosis       VARCHAR(255) NULL,
    doctor_notes    TEXT         NULL,
    consulted_at    DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
    INDEX idx_consultation_doctor (doctor_id),
    CONSTRAINT fk_consultation_appointment
        FOREIGN KEY (appointment_id) REFERENCES APPOINTMENT_TABLE (appointment_id)
        ON UPDATE CASCADE ON DELETE RESTRICT,
    CONSTRAINT fk_consultation_doctor
        FOREIGN KEY (doctor_id) REFERENCES DOCTOR_TABLE (doctor_id)
        ON UPDATE CASCADE ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS LAB_REQUEST_TABLE (
    lab_request_id  INT AUTO_INCREMENT PRIMARY KEY,
    consultation_id INT          NOT NULL,
    test_name       VARCHAR(100) NOT NULL,
    lab_status      VARCHAR(15)  NOT NULL DEFAULT 'requested',
    result_summary  VARCHAR(255) NULL,
    result_file     VARCHAR(255) NULL,
    requested_at    DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
    completed_at    DATETIME     NULL,
    INDEX idx_lab_consultation (consultation_id),
    CONSTRAINT chk_lab_status CHECK (lab_status IN ('requested', 'in progress', 'completed')),
    CONSTRAINT fk_lab_consultation
        FOREIGN KEY (consultation_id) REFERENCES CONSULTATION_TABLE (consultation_id)
        ON UPDATE CASCADE ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS MEDICINE_TABLE (
    medicine_id  INT AUTO_INCREMENT PRIMARY KEY,
    generic_name VARCHAR(100) NOT NULL,
    brand_name   VARCHAR(100) NULL,
    dosage_form  VARCHAR(30)  NOT NULL,
    strength     VARCHAR(30)  NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS PRESCRIPTION_TABLE (
    prescription_id INT AUTO_INCREMENT PRIMARY KEY,
    consultation_id INT          NOT NULL UNIQUE,
    issued_at       DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
    instructions    VARCHAR(255) NULL,
    CONSTRAINT fk_prescription_consultation
        FOREIGN KEY (consultation_id) REFERENCES CONSULTATION_TABLE (consultation_id)
        ON UPDATE CASCADE ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS PRESCRIPTION_ITEM_TABLE (
    rx_item_id      INT AUTO_INCREMENT PRIMARY KEY,
    prescription_id INT         NOT NULL,
    medicine_id     INT         NOT NULL,
    dosage          VARCHAR(50) NOT NULL,
    frequency       VARCHAR(50) NOT NULL,
    duration_days   INT         NOT NULL,
    quantity        INT         NOT NULL,
    INDEX idx_rx_item_prescription (prescription_id),
    INDEX idx_rx_item_medicine (medicine_id),
    CONSTRAINT chk_rx_duration CHECK (duration_days > 0),
    CONSTRAINT chk_rx_quantity CHECK (quantity > 0),
    CONSTRAINT fk_rx_item_prescription
        FOREIGN KEY (prescription_id) REFERENCES PRESCRIPTION_TABLE (prescription_id)
        ON UPDATE CASCADE ON DELETE CASCADE,
    CONSTRAINT fk_rx_item_medicine
        FOREIGN KEY (medicine_id) REFERENCES MEDICINE_TABLE (medicine_id)
        ON UPDATE CASCADE ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- =============================================================================
-- Group 4: Billing & Payments + Group 5: Storage & Inventory
-- (Ordered to satisfy foreign key references cleanly)
-- =============================================================================

CREATE TABLE IF NOT EXISTS SERVICE_TABLE (
    service_id   INT AUTO_INCREMENT PRIMARY KEY,
    service_name VARCHAR(100)  NOT NULL,
    description  VARCHAR(255)  NULL,
    price        DECIMAL(10,2) NOT NULL,
    is_active    BOOLEAN       NOT NULL DEFAULT TRUE,
    CONSTRAINT chk_service_price CHECK (price >= 0)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS SUPPLIER_TABLE (
    supplier_id    INT AUTO_INCREMENT PRIMARY KEY,
    supplier_name  VARCHAR(100) NOT NULL,
    contact_person VARCHAR(100) NULL,
    contact_no     VARCHAR(15)  NOT NULL,
    email          VARCHAR(100) NULL,
    address        VARCHAR(255) NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS INVENTORY_ITEM_TABLE (
    item_id          INT AUTO_INCREMENT PRIMARY KEY,
    medicine_id      INT           NULL, -- NULL allowed for non-medicine supplies/equipment
    item_name        VARCHAR(100)  NOT NULL,
    category         VARCHAR(30)   NOT NULL,
    unit             VARCHAR(20)   NOT NULL,
    qty_on_hand      INT           NOT NULL DEFAULT 0,
    unit_cost        DECIMAL(10,2) NOT NULL,
    storage_location VARCHAR(50)   NULL,
    INDEX idx_inventory_medicine (medicine_id),
    CONSTRAINT chk_inventory_category CHECK (category IN ('Medicine', 'supply', 'equipment')),
    CONSTRAINT chk_inventory_qty      CHECK (qty_on_hand >= 0),
    CONSTRAINT chk_inventory_cost     CHECK (unit_cost >= 0),
    CONSTRAINT fk_inventory_medicine
        FOREIGN KEY (medicine_id) REFERENCES MEDICINE_TABLE (medicine_id)
        ON UPDATE CASCADE ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS BILLING_TABLE (
    bill_id        INT AUTO_INCREMENT PRIMARY KEY,
    appointment_id INT           NOT NULL UNIQUE,
    subtotal       DECIMAL(10,2) NOT NULL,
    discount       DECIMAL(10,2) NOT NULL DEFAULT 0.00,
    total_amount   DECIMAL(10,2) NOT NULL,
    bill_status    VARCHAR(10)   NOT NULL DEFAULT 'unpaid',
    issued_at      DATETIME      NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT chk_billing_amounts CHECK (subtotal >= 0 AND discount >= 0 AND total_amount >= 0),
    CONSTRAINT chk_billing_status  CHECK (bill_status IN ('unpaid', 'partial', 'paid')),
    CONSTRAINT fk_billing_appointment
        FOREIGN KEY (appointment_id) REFERENCES APPOINTMENT_TABLE (appointment_id)
        ON UPDATE CASCADE ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS PAYMENT_TABLE (
    payment_id     INT AUTO_INCREMENT PRIMARY KEY,
    bill_id        INT           NOT NULL,
    amount_paid    DECIMAL(10,2) NOT NULL,
    payment_method VARCHAR(15)   NOT NULL,
    reference_no   VARCHAR(50)   NULL, -- NULL allowed for cash payments
    paid_at        DATETIME      NOT NULL DEFAULT CURRENT_TIMESTAMP,
    INDEX idx_payment_bill (bill_id),
    CONSTRAINT chk_payment_amount CHECK (amount_paid > 0),
    CONSTRAINT chk_payment_method CHECK (payment_method IN ('cash', 'GCash', 'card')),
    CONSTRAINT fk_payment_bill
        FOREIGN KEY (bill_id) REFERENCES BILLING_TABLE (bill_id)
        ON UPDATE CASCADE ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS BILL_ITEM_TABLE (
    bill_item_id INT AUTO_INCREMENT PRIMARY KEY,
    bill_id      INT           NOT NULL,
    service_id   INT           NULL, -- NULL when line item is an inventory supply
    item_id      INT           NULL, -- NULL when line item is a clinical service
    description  VARCHAR(255)  NOT NULL,
    quantity     INT           NOT NULL,
    unit_price   DECIMAL(10,2) NOT NULL,
    subtotal     DECIMAL(10,2) NOT NULL,
    INDEX idx_bill_item_bill (bill_id),
    INDEX idx_bill_item_service (service_id),
    INDEX idx_bill_item_inventory (item_id),
    CONSTRAINT chk_bill_item_source CHECK (service_id IS NOT NULL OR item_id IS NOT NULL),
    CONSTRAINT chk_bill_item_values CHECK (quantity > 0 AND unit_price >= 0 AND subtotal >= 0),
    CONSTRAINT fk_bill_item_bill
        FOREIGN KEY (bill_id) REFERENCES BILLING_TABLE (bill_id)
        ON UPDATE CASCADE ON DELETE CASCADE,
    CONSTRAINT fk_bill_item_service
        FOREIGN KEY (service_id) REFERENCES SERVICE_TABLE (service_id)
        ON UPDATE CASCADE ON DELETE RESTRICT,
    CONSTRAINT fk_bill_item_inventory
        FOREIGN KEY (item_id) REFERENCES INVENTORY_ITEM_TABLE (item_id)
        ON UPDATE CASCADE ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS STOCK_TRANSACTION_TABLE (
    txn_id       INT AUTO_INCREMENT PRIMARY KEY,
    item_id      INT          NOT NULL,
    supplier_id  INT          NULL, -- NULL unless txn_type = 'stock-in'
    bill_item_id INT          NULL, -- NULL unless billed stock-out
    recorded_by  INT          NOT NULL,
    txn_type     VARCHAR(10)  NOT NULL,
    quantity     INT          NOT NULL,
    expiry_date  DATE         NULL,
    txn_date     DATETIME     NOT NULL DEFAULT CURRENT_TIMESTAMP,
    remarks      VARCHAR(255) NULL,
    INDEX idx_stock_txn_item (item_id),
    INDEX idx_stock_txn_supplier (supplier_id),
    INDEX idx_stock_txn_bill_item (bill_item_id),
    INDEX idx_stock_txn_recorded_by (recorded_by),
    CONSTRAINT chk_stock_txn_type CHECK (txn_type IN ('stock-in', 'stock-out', 'adjustment')),
    CONSTRAINT chk_stock_txn_qty  CHECK (quantity <> 0),
    CONSTRAINT fk_stock_txn_item
        FOREIGN KEY (item_id) REFERENCES INVENTORY_ITEM_TABLE (item_id)
        ON UPDATE CASCADE ON DELETE RESTRICT,
    CONSTRAINT fk_stock_txn_supplier
        FOREIGN KEY (supplier_id) REFERENCES SUPPLIER_TABLE (supplier_id)
        ON UPDATE CASCADE ON DELETE SET NULL,
    CONSTRAINT fk_stock_txn_bill_item
        FOREIGN KEY (bill_item_id) REFERENCES BILL_ITEM_TABLE (bill_item_id)
        ON UPDATE CASCADE ON DELETE SET NULL,
    CONSTRAINT fk_stock_txn_user
        FOREIGN KEY (recorded_by) REFERENCES USER_TABLE (user_id)
        ON UPDATE CASCADE ON DELETE RESTRICT
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

SET FOREIGN_KEY_CHECKS = 1;
