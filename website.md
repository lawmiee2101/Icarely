# iCarely — Website Overview

## Purpose
**iCarely** is a clinic appointment and queue system for a single private outpatient clinic. It replaces paper logbooks to prevent double-booking, overbooked doctor sessions, and unclear waiting times.

## Who Uses It
- **Patients:** Find a doctor, book or cancel an appointment, view their live queue number and estimated wait time, and review prescriptions, lab tests, and receipts.
- **Walk-In Patients:** Can visit the clinic without an online account—receptionists register them at the desk and add them to an available session queue.
- **Receptionists:** Check in arriving patients, register walk-ins, manage appointments, and handle billing and payments.
- **Doctors:** Call the next patient in their queue, review allergy warnings, record visit details, prescribe medicines, and order lab tests.
- **Administrators:** Create and manage staff/doctor accounts, set doctor schedules and service prices, track clinic supplies, and review activity logs.

## Pages
- **Home (`index.html`):** Overview of how clinic visits work, quick doctor search, and FAQs.
- **Find a Doctor (`pages/doctors.html`):** Search doctors by name or specialization and see open session slots.
- **Book Appointment (`pages/book.html`):** Reserve an available session slot and enter patient details and allergies.
- **Sign In (`pages/login.html`):** One shared login page for everyone—each user is automatically taken to their own workspace after signing in.
- **Role Workspaces:**
  - Patient Portal (`pages/patient.html`)
  - Reception Front Desk (`pages/reception.html`)
  - Doctor Workspace (`pages/doctor.html`)
  - Admin Dashboard (`pages/admin.html`)

## Core Clinic Rules
1. **No Overbooking:** Once a doctor's session reaches its patient limit, no more bookings are accepted.
2. **No Double-Booking:** A patient can only hold one active booking per doctor session.
3. **Check-In Queue Numbers:** Queue numbers are given only when a patient arrives at reception and reset to `#1` for every new session.
4. **Estimated Wait Time:** Calculated by multiplying the number of waiting patients ahead by the doctor's average consultation minutes.
5. **Allergy Safety:** Recorded patient allergies are shown to the doctor before prescribing medicine.
6. **Locked Bill Prices & Stock Updates:** Service and supply prices are saved on the bill at checkout, and billed supplies automatically reduce clinic stock and alert admins when stock is low.
7. **Privacy & Accountability:** All logins and important record updates are saved in the clinic activity log in line with the Data Privacy Act of 2012 (RA 10173).
