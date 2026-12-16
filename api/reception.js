const { getPool, withTransaction } = require('./_lib/db');
const { requireAuth, logActivity } = require('./_lib/auth');

function httpError(status, message) {
  const err = new Error(message);
  err.status = status;
  return err;
}

module.exports = async (req, res) => {
  const user = requireAuth(req, res, ['receptionist', 'admin']);
  if (!user) return;

  if (req.method === 'GET') {
    try {
      const pool = getPool();
      const [[appointments], [schedules], [services], [inventory], [bills]] = await Promise.all([
        pool.execute(
          `SELECT a.appointment_id, a.schedule_id, a.patient_id, a.status, a.booked_at,
                  p.full_name AS patient_name, p.contact_no,
                  d.full_name AS doctor_name,
                  DATE_FORMAT(s.session_date, '%Y-%m-%d') AS session_date,
                  TIME_FORMAT(s.start_time, '%H:%i') AS start_time,
                  s.avg_consult_minutes,
                  q.ticket_id, q.queue_no, q.queue_status
           FROM APPOINTMENT_TABLE a
           JOIN PATIENT_TABLE p ON p.patient_id = a.patient_id
           JOIN SCHEDULE_TABLE s ON s.schedule_id = a.schedule_id
           JOIN DOCTOR_TABLE d ON d.doctor_id = s.doctor_id
           LEFT JOIN QUEUE_TICKET_TABLE q ON q.appointment_id = a.appointment_id
           ORDER BY s.session_date DESC, COALESCE(q.queue_no, 9999) ASC, a.booked_at ASC
           LIMIT 80`
        ),
        pool.execute(
          `SELECT s.schedule_id, d.full_name AS doctor_name, d.specialization,
                  DATE_FORMAT(s.session_date, '%Y-%m-%d') AS session_date,
                  TIME_FORMAT(s.start_time, '%H:%i') AS start_time,
                  TIME_FORMAT(s.end_time, '%H:%i') AS end_time,
                  s.max_patients, s.avg_consult_minutes,
                  COUNT(CASE WHEN a.status IN ('booked','checked-in','completed') THEN 1 END) AS booked_count
           FROM SCHEDULE_TABLE s
           JOIN DOCTOR_TABLE d ON d.doctor_id = s.doctor_id
           LEFT JOIN APPOINTMENT_TABLE a ON a.schedule_id = s.schedule_id
           GROUP BY s.schedule_id, d.full_name, d.specialization, s.session_date, s.start_time, s.end_time, s.max_patients, s.avg_consult_minutes
           ORDER BY s.session_date ASC, s.start_time ASC`
        ),
        pool.execute('SELECT service_id, service_name, price FROM SERVICE_TABLE WHERE is_active = TRUE ORDER BY service_id ASC'),
        pool.execute('SELECT item_id, item_name, unit, qty_on_hand, unit_cost FROM INVENTORY_ITEM_TABLE WHERE qty_on_hand > 0 ORDER BY item_name ASC'),
        pool.execute(
          `SELECT b.bill_id, b.appointment_id, p.full_name AS patient_name, b.subtotal, b.discount, b.total_amount, b.bill_status, b.issued_at
           FROM BILLING_TABLE b
           JOIN APPOINTMENT_TABLE a ON a.appointment_id = b.appointment_id
           JOIN PATIENT_TABLE p ON p.patient_id = a.patient_id
           ORDER BY b.issued_at DESC LIMIT 30`
        ),
      ]);

      res.status(200).json({ user, appointments, schedules, services, inventory, bills });
    } catch (err) {
      console.error('[api/reception GET]', err.message);
      res.status(500).json({ error: 'Unable to load reception data.' });
    }
    return;
  }

  if (req.method !== 'POST') {
    res.status(405).json({ error: 'Method not allowed' });
    return;
  }

  const body = req.body || {};
  const action = String(body.action || '');

  try {
    // Register walk-in patient (user_id = NULL), book slot, and issue queue ticket atomically
    if (action === 'walkin') {
      const scheduleId = Number(body.schedule_id);
      const fullName = String(body.full_name || '').trim();
      const birthDate = String(body.birth_date || '').trim();
      const sex = String(body.sex || '').trim().toUpperCase();
      const contactNo = String(body.contact_no || '').trim();
      const address = String(body.address || '').trim() || null;
      const allergies = String(body.allergies || '').trim() || null;

      if (!scheduleId || !fullName || !birthDate || !['M', 'F'].includes(sex) || !contactNo) {
        throw httpError(400, 'Schedule, full name, birth date, sex (M/F), and contact number are required.');
      }

      const created = await withTransaction(async (conn) => {
        const [schedules] = await conn.execute(
          'SELECT schedule_id, max_patients, avg_consult_minutes FROM SCHEDULE_TABLE WHERE schedule_id = ? FOR UPDATE',
          [scheduleId]
        );
        if (!schedules.length) throw httpError(404, 'Schedule not found.');

        const [countRows] = await conn.execute(
          `SELECT COUNT(*) AS active_count FROM APPOINTMENT_TABLE WHERE schedule_id = ? AND status IN ('booked','checked-in','completed')`,
          [scheduleId]
        );
        if (Number(countRows[0].active_count) >= Number(schedules[0].max_patients)) {
          throw httpError(409, 'Selected session is full.');
        }

        // hanapin muna kung may existing na patient para di madoble
        const [existing] = await conn.execute(
          `SELECT patient_id FROM PATIENT_TABLE
           WHERE LOWER(TRIM(full_name)) = LOWER(?) AND birth_date = ? AND TRIM(contact_no) = ?
           LIMIT 1`,
          [fullName, birthDate, contactNo]
        );

        let patientId;
        if (existing.length) {
          patientId = Number(existing[0].patient_id);
        } else {
          const [pat] = await conn.execute(
            `INSERT INTO PATIENT_TABLE (user_id, full_name, birth_date, sex, contact_no, address, allergies)
             VALUES (NULL, ?, ?, ?, ?, ?, ?)`,
            [fullName, birthDate, sex, contactNo, address, allergies]
          );
          patientId = Number(pat.insertId);
        }

        // block pag naka-book na siya sa same session
        let appointmentId;
        try {
          const [appt] = await conn.execute(
            `INSERT INTO APPOINTMENT_TABLE (schedule_id, patient_id, status) VALUES (?, ?, 'checked-in')`,
            [scheduleId, patientId]
          );
          appointmentId = Number(appt.insertId);
        } catch (err) {
          if (err && err.code === 'ER_DUP_ENTRY') {
            throw httpError(409, 'This patient already has a booking for this session.');
          }
          throw err;
        }

        const [qStats] = await conn.execute(
          `SELECT COALESCE(MAX(q.queue_no), 0) + 1 AS next_q
           FROM QUEUE_TICKET_TABLE q
           JOIN APPOINTMENT_TABLE a ON a.appointment_id = q.appointment_id
           WHERE a.schedule_id = ?`,
          [scheduleId]
        );
        const queueNo = Number(qStats[0].next_q);

        const [ticket] = await conn.execute(
          `INSERT INTO QUEUE_TICKET_TABLE (appointment_id, queue_no, queue_status) VALUES (?, ?, 'waiting')`,
          [appointmentId, queueNo]
        );

        await logActivity(conn, {
          userId: user.user_id,
          action: 'ADD',
          tableName: 'QUEUE_TICKET_TABLE',
          recordId: ticket.insertId,
          details: `Registered walk-in "${fullName}" as Queue #${queueNo} on schedule #${scheduleId}`,
        });

        return { patient_id: patientId, appointment_id: appointmentId, ticket_id: Number(ticket.insertId), queue_no: queueNo };
      });

      res.status(201).json(created);
      return;
    }

    if (action === 'cancel_appointment') {
      const appointmentId = Number(body.appointment_id);
      if (!appointmentId) throw httpError(400, 'appointment_id is required.');
      const pool = getPool();
      await pool.execute(`UPDATE APPOINTMENT_TABLE SET status = 'cancelled' WHERE appointment_id = ? AND status = 'booked'`, [appointmentId]);
      await logActivity(pool, {
        userId: user.user_id,
        action: 'EDIT',
        tableName: 'APPOINTMENT_TABLE',
        recordId: appointmentId,
        details: `Cancelled appointment #${appointmentId}`,
      });
      res.status(200).json({ ok: true });
      return;
    }

    if (action === 'mark_no_show') {
      const appointmentId = Number(body.appointment_id);
      if (!appointmentId) throw httpError(400, 'appointment_id is required.');
      const pool = getPool();
      await pool.execute(
        `UPDATE APPOINTMENT_TABLE SET status = 'no-show' WHERE appointment_id = ? AND status = 'booked'`,
        [appointmentId]
      );
      await logActivity(pool, {
        userId: user.user_id,
        action: 'EDIT',
        tableName: 'APPOINTMENT_TABLE',
        recordId: appointmentId,
        details: `Marked appointment #${appointmentId} as no-show`,
      });
      res.status(200).json({ ok: true });
      return;
    }

    if (action === 'record_payment') {
      const billId = Number(body.bill_id);
      const amountPaid = Number(body.amount_paid);
      const paymentMethod = String(body.payment_method || '').trim();
      const referenceNo = String(body.reference_no || '').trim() || null;

      if (!billId || !Number.isFinite(amountPaid) || amountPaid <= 0) {
        throw httpError(400, 'Valid bill_id and positive amount_paid are required.');
      }
      if (!['cash', 'GCash', 'card'].includes(paymentMethod)) {
        throw httpError(400, 'Invalid payment_method (must be cash, GCash, or card).');
      }
      if (['GCash', 'card'].includes(paymentMethod) && !referenceNo) {
        throw httpError(400, `A reference_no is required for ${paymentMethod} payments.`);
      }

      const updated = await withTransaction(async (conn) => {
        const [bills] = await conn.execute(
          'SELECT bill_id, total_amount, bill_status FROM BILLING_TABLE WHERE bill_id = ? FOR UPDATE',
          [billId]
        );
        if (!bills.length) throw httpError(404, 'Bill not found.');
        if (bills[0].bill_status === 'paid') throw httpError(409, 'This bill is already fully paid.');

        const [pay] = await conn.execute(
          `INSERT INTO PAYMENT_TABLE (bill_id, amount_paid, payment_method, reference_no)
           VALUES (?, ?, ?, ?)`,
          [billId, amountPaid, paymentMethod, referenceNo]
        );

        const [sumRows] = await conn.execute(
          'SELECT COALESCE(SUM(amount_paid), 0) AS total_paid FROM PAYMENT_TABLE WHERE bill_id = ?',
          [billId]
        );
        const totalPaid = Number(sumRows[0].total_paid);
        const nextStatus = totalPaid >= Number(bills[0].total_amount) ? 'paid' : 'partial';

        await conn.execute('UPDATE BILLING_TABLE SET bill_status = ? WHERE bill_id = ?', [nextStatus, billId]);
        await logActivity(conn, {
          userId: user.user_id,
          action: 'ADD',
          tableName: 'PAYMENT_TABLE',
          recordId: pay.insertId,
          details: `Recorded ${paymentMethod} payment (${amountPaid.toFixed(2)}) for bill #${billId} (${nextStatus})`,
        });

        return { payment_id: Number(pay.insertId), bill_id: billId, total_paid: totalPaid, bill_status: nextStatus };
      });

      res.status(201).json(updated);
      return;
    }

    res.status(400).json({ error: 'Unknown reception action.' });
  } catch (err) {
    const status = err.status || 500;
    if (status >= 500) console.error('[api/reception POST]', err.message);
    res.status(status).json({ error: status >= 500 ? 'Reception action failed.' : err.message });
  }
};
