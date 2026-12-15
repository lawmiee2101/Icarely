# iCarely

A web-based clinic appointment and queue management system for a small outpatient clinic. Patients can book a doctor's session, get a queue number when they check in, and see their estimated wait. The clinic's records, billing, and inventory are kept in one database.

DBMS project of Group 8, PUP CCIS.

## Members

Frontend
- China S. De Oro
- Christian Manuel M. Ignacio

Backend and database
- Lawrence M. Belocura
- Paolo N. Cablao

## Built with

- HTML, CSS, JavaScript (GSAP and Lenis for animations)
- TiDB Cloud (MySQL-compatible) for the database
- TiDB Data Service for the API
- Vercel for hosting

## Folders

```
api/tidb.js                      connects the website to TiDB
project/backend/schema.sql       the 20 tables
project/backend/icarely_tests.sql  test cases
project/public/                  the website
```

## Running it

1. Run `schema.sql` in the TiDB SQL Editor.
2. Make the endpoints in TiDB Data Service: `/doctors`, `/schedules`, `/appointments`, and `/login`.
3. Add these in Vercel under Settings > Environment Variables:

```
TIDB_APP_URL
TIDB_PUBLIC_KEY
TIDB_PRIVATE_KEY
```

## Vercel Link
https://icarely.vercel.app/
