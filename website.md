# Project Context: iCarely

## 1. Executive Summary & Purpose
**iCarely** is a web-based clinic appointment and queue management system designed for a small private outpatient clinic. It addresses long waiting times, manual logbook errors, double-booking, and overbooked doctor sessions.

The system connects appointments to on-the-day clinic check-ins, provides real-time queue tickets with estimated waiting times based on doctor consultation averages, and unifies electronic medical consultations, prescriptions, billing, and inventory tracking in a single relational database.

- **Target Deployment**: Single-branch private outpatient clinic.
- **Roles**: Administrator, Receptionist, Doctor, Patient (plus unregistered Walk-in patients managed by reception).
- **Core Stack**: 
  - Frontend: HTML/CSS/Tailwind, JS
  - Backend: Node.js / Express or Serverless API
  - Database: MySQL (TiDB Cloud)
  - Hosting: Vercel (`*.vercel.app`)

---

## 2. Core Functional Modules

### A. Accounts & Access Control
- **Role-Based Access Control (RBAC)**: Supports `admin`, `receptionist`, `doctor`, and `patient`.
- **Walk-in Handling**: Walk-in patients are created and managed by receptionists and do not require user login accounts (`user_id` can be `NULL` in `PATIENT_TABLE`).
- **Audit Logging**: `ACTIVITY_LOG_TABLE` logs all critical data mutations (ADD, EDIT, DELETE, LOGIN) for compliance with the Data Privacy Act of 2012 (RA 10173).
- **Notifications**: Internal alerts, SMS, or email dispatch for appointment confirmations, upcoming queue alerts ("your turn is near"), and low-stock inventory warnings.

### B. Booking & Dynamic Queueing
- **Session-Based Scheduling**: Doctors establish session slots per date with defined start/end times and a strict `max_patients` limit.
- **No Overbooking**: Sessions reject new bookings once slot capacity is reached.
- **No Duplicate Booking**: A patient cannot hold multiple active bookings within the exact same doctor session.
- **On-Arrival Queue Tickets**: Tickets are issued strictly upon physical check-in at the clinic, resetting queue numbers back to `1` for each session.
- **Wait Time Calculation**: Estimated wait time is computed as:
  $$\text{Estimated Wait (minutes)} = (\text{Queue Position} - 1) \times \text{avg\_consult\_minutes}$$

### C. Clinical Visits & Records
- **Consultations**: Doctors record vitals (blood pressure, temperature, weight), chief complaints, clinical diagnoses, and notes tied to specific appointments.
- **Prescriptions & Safety**: Multi-item medication prescriptions linked to a catalog (`MEDICINE_TABLE`). Patient allergy history in `PATIENT_TABLE` must be cross-referenced prior to prescribing.
- **Laboratory Requests**: Ordering and attachment tracking for diagnostic results (e.g., CBC, urinalysis).

### D. Billing & Payments
- **Itemized Invoicing**: Consolidates clinical services (`SERVICE_TABLE`) and clinic-administered inventory items/supplies (`INVENTORY_ITEM_TABLE`).
- **Historical Price Protection**: Prices and line-item subtotals are locked in `BILL_ITEM_TABLE` at checkout time to prevent retro-active changes if service catalog prices adjust later.
- **Discounts & Partial Payments**: Supports senior citizen / PWD discounts and multi-part installment payments via Cash, GCash, or Card (storing payment reference numbers).

### E. Inventory & Supply Chain
- **Stock Movement Ledger**: Every item change (stock-in from suppliers, automated stock-out via bill items, or manual stock adjustments) generates an immutable record in `STOCK_TRANSACTION_TABLE`.
- **Automated Restock Alerts**: Triggers admin notifications whenever `qty_on_hand` falls below the low-stock threshold.

---

## 3. Key Integrity & Business Rules
1. **No Overbooking**: Check `COUNT(appointment_id) < max_patients` before inserting a new appointment for a given `schedule_id`.
2. **No Double-Booking**: Enforced by composite unique constraint or trigger preventing duplicate active bookings by the same `patient_id` on the same `schedule_id`.
3. **Queue Ticket Issuance**: Exactly 0 or 1 ticket per appointment. Tickets are only created when `status` transitions to checked-in.
4. **Queue Number Reset**: `queue_no` sequences increment starting at 1 for each respective `schedule_id`.
5. **Bill Immutability**: All price and subtotal calculations must be snapshotted directly into `BILL_ITEM_TABLE` and `BILLING_TABLE` at checkout time to prevent changes from service price adjustments.
6. **Stock Reduction**: Stock items billed in `BILL_ITEM_TABLE` automatically spawn a `stock-out` record in `STOCK_TRANSACTION_TABLE` and reduce `INVENTORY_ITEM_TABLE.qty_on_hand`.