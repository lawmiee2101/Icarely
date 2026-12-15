# iCarely

iCarely is a web-based appointment and queue management system built for a small private outpatient clinic. It helps patients book doctor sessions online, check in at reception for a live queue number, and see their estimated waiting time—while keeping medical visits, prescriptions, billing, and clinic supplies organized in one place.

DBMS project of Group 8, PUP CCIS.

## Team Members

**Frontend**
- China S. De Oro
- Christian Manuel M. Ignacio

**Backend & Database**
- Lawrence M. Belocura
- Paolo N. Cablao

## What It Does

- **Book Appointments:** Patients pick a doctor and an open session. Full sessions automatically close, and patients cannot double-book the same session.
- **Walk-In & Queue Tickets:** Receptionists check in booked patients or register walk-ins and issue a queue number starting at #1 per doctor session.
- **Estimated Wait Times:** Patients see an estimate of how long they will wait based on how many people are ahead of them and the doctor's usual consultation time.
- **Consultations & Prescriptions:** Doctors check patient allergies before prescribing medicines, record visit notes, and track lab tests.
- **Billing & Inventory:** Receptionists create itemized bills (supporting Cash, GCash, Card, and discounts), and billed supplies automatically update clinic stock and warn admins when items run low.
- **Activity Logs:** Logins and important changes are automatically recorded for privacy and accountability.

## Project Folders

```
api/                               Server routes for login, booking, check-in, billing, and dashboards
project/backend/schema.sql         Database structure (20 tables)
project/backend/sample_data.sql    Sample clinic data for testing
project/backend/icarely_tests.sql  Database test cases
project/public/                    Website pages, styles, and scripts
```

## How to Run

### Option 1: Quick Frontend Preview (No Database Needed)
```bash
npx serve project/public
```
Open the shown local URL in your browser. All pages and role dashboards will run in preview mode using sample data.

### Option 2: Full App with Live TiDB Database (Local)
1. Run `project/backend/schema.sql` and `project/backend/sample_data.sql` in the TiDB Cloud SQL Editor.
2. Install dependencies:
   ```bash
   npm install
   ```
3. Copy `.env.example` to `.env.local` and fill in your TiDB details and a random `JWT_SECRET`.
4. Start the local server:
   ```bash
   npx vercel dev
   ```

### Option 3: Deploy on Vercel
1. Add the variables from `.env.example` under **Vercel → Settings → Environment Variables**.
2. Push your code to `main`—Vercel deploys automatically.

### Demo Accounts (Seeded Data)
All demo accounts use the password `password123`:
- **Admin:** `admin1`
- **Receptionist:** `recep1`
- **Doctor:** `doc1`
- **Patient:** `pat1`

## Live Website
https://icarely.vercel.app/
