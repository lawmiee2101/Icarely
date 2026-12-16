const { getPool, withTransaction } = require('./_lib/db');
const { requireAuth, logActivity } = require('./_lib/auth');

module.exports = async (req, res) => {
  const user = requireAuth(req, res, ['patient', 'admin']);
  if (!user) return;

  const pool = getPool();

  if (req.method === 'GET') {
    try {
      const [patRows] = await pool.execute(
        'SELECT patient_id, full_name, birth_date, sex, contact_no, address, allergies FROM PATIENT_TABLE WHERE user_id = ? LIMIT 1',
        [user.user_id]
      );
      const patient = patRows[0] || null;
      if (!patient) {
        res.status(200).json({ user, patient: null, appointments: [], activeTicket: null, consultations: [], prescriptions: [], labs: [], bills: [], notifications: [] });
        return;
      }

      const patientId = Number(patient.patient_id);

      const [[appointments], [consultations], [prescriptions], [labs], [bills], [notifications]] = await Promise.all([
        pool.execute(
          `SELECT a.appointment_id, a.schedule_id, a.status, a.booked_at,
                  d.full_name AS doctor_name, d.specialization,
                  DATE_FORMAT(s.session_date, '%Y-%m-%d') AS session_date,
                  TIME_FORMAT(s.start_time, '%H:%i') AS start_time,
                  TIME_FORMAT(s.end_time, '%H:%i') AS end_time,
                  s.avg_consult_minutes,
                  q.ticket_id, q.queue_no, q.queue_status
           FROM APPOINTMENT_TABLE a
           JOIN SCHEDULE_TABLE s ON s.schedule_id = a.schedule_id
           JOIN DOCTOR_TABLE d ON d.doctor_id = s.doctor_id
           LEFT JOIN QUEUE_TICKET_TABLE q ON q.appointment_id = a.appointment_id
           WHERE a.patient_id = ?
           ORDER BY s.session_date DESC, s.start_time ASC`,
          [patientId]
        ),
        pool.execute(
          `SELECT c.consultation_id, d.full_name AS doctor_name, c.chief_complaint, c.diagnosis,
                  c.blood_pressure, c.temperature, c.weight_kg, c.consulted_at
           FROM CONSULTATION_TABLE c
           JOIN APPOINTMENT_TABLE a ON a.appointment_id = c.appointment_id
           JOIN DOCTOR_TABLE d ON d.doctor_id = c.doctor_id
           WHERE a.patient_id = ?
           ORDER BY c.consulted_at DESC`,
          [patientId]
        ),
        pool.execute(
          `SELECT p.prescription_id, p.issued_at, p.instructions,
                  m.generic_name, m.brand_name, m.strength,
                  pi.dosage, pi.frequency, pi.duration_days, pi.quantity
           FROM PRESCRIPTION_TABLE p
           JOIN CONSULTATION_TABLE c ON c.consultation_id = p.consultation_id
           JOIN APPOINTMENT_TABLE a ON a.appointment_id = c.appointment_id
           JOIN PRESCRIPTION_ITEM_TABLE pi ON pi.prescription_id = p.prescription_id
           JOIN MEDICINE_TABLE m ON m.medicine_id = pi.medicine_id
           WHERE a.patient_id = ?
           ORDER BY p.issued_at DESC`,
          [patientId]
        ),
        pool.execute(
          `SELECT l.lab_request_id, l.test_name, l.lab_status, l.result_summary, l.requested_at, l.completed_at
           FROM LAB_REQUEST_TABLE l
           JOIN CONSULTATION_TABLE c ON c.consultation_id = l.consultation_id
           JOIN APPOINTMENT_TABLE a ON a.appointment_id = c.appointment_id
           WHERE a.patient_id = ?
           ORDER BY l.requested_at DESC`,
          [patientId]
        ),
        pool.execute(
          `SELECT b.bill_id, b.subtotal, b.discount, b.total_amount, b.bill_status, b.issued_at
           FROM BILLING_TABLE b
           JOIN APPOINTMENT_TABLE a ON a.appointment_id = b.appointment_id
           WHERE a.patient_id = ?
           ORDER BY b.issued_at DESC`,
          [patientId]
        ),
        pool.execute(
          `SELECT notification_id, title, message, channel, is_read, sent_at
           FROM NOTIFICATION_TABLE
           WHERE user_id = ?
           ORDER BY sent_at DESC LIMIT 20`,
          [user.user_id]
        ),
      ]);

      // Compute dynamic wait time for the patient's active queue ticket: (waiting ahead) * avg_consult_minutes
      let activeTicket = null;
      const liveAppt = appointments.find((a) => a.ticket_id && ['waiting', 'serving'].includes(a.queue_status));
      if (liveAppt) {
        const [aheadRows] = await pool.execute(
          `SELECT COUNT(*) AS ahead
           FROM QUEUE_TICKET_TABLE q
           JOIN APPOINTMENT_TABLE a ON a.appointment_id = q.appointment_id
           WHERE a.schedule_id = ?
             AND q.queue_status IN ('waiting', 'serving')
             AND q.queue_no < ?`,
          [liveAppt.schedule_id, liveAppt.queue_no]
        );
        const waitingAhead = Number(aheadRows[0].ahead || 0);
        activeTicket = {
          ticket_id: Number(liveAppt.ticket_id),
          queue_no: Number(liveAppt.queue_no),
          queue_status: liveAppt.queue_status,
          doctor_name: liveAppt.doctor_name,
          session_date: liveAppt.session_date,
          waiting_ahead: waitingAhead,
          avg_consult_minutes: Number(liveAppt.avg_consult_minutes),
          estimated_wait_minutes: liveAppt.queue_status === 'serving' ? 0 : waitingAhead * Number(liveAppt.avg_consult_minutes),
        };
      }

      res.status(200).json({ user, patient, appointments, activeTicket, consultations, prescriptions, labs, bills, notifications });
    } catch (err) {
      console.error('[api/patient GET]', err.message);
      res.status(500).json({ error: 'Unable to load patient portal.' });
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
    if (action === 'cancel_appointment') {
      const appointmentId = Number(body.appointment_id);
      if (!appointmentId) {
        res.status(400).json({ error: 'appointment_id is required.' });
        return;
      }
      await pool.execute(
        `UPDATE APPOINTMENT_TABLE a
         JOIN PATIENT_TABLE p ON p.patient_id = a.patient_id
         SET a.status = 'cancelled'
         WHERE a.appointment_id = ? AND p.user_id = ? AND a.status = 'booked'`,
        [appointmentId, user.user_id]
      );
      await logActivity(pool, {
        userId: user.user_id,
        action: 'EDIT',
        tableName: 'APPOINTMENT_TABLE',
        recordId: appointmentId,
        details: `Patient cancelled appointment #${appointmentId}`,
      });
      res.status(200).json({ ok: true });
      return;
    }

    if (action === 'reschedule_appointment') {
      const appointmentId = Number(body.appointment_id);
      const newScheduleId = Number(body.new_schedule_id);
      if (!appointmentId || !newScheduleId) {
        res.status(400).json({ error: 'appointment_id and new_schedule_id are required.' });
        return;
      }

      const rescheduled = await withTransaction(async (conn) => {
        const [appts] = await conn.execute(
          `SELECT a.appointment_id, a.patient_id, a.status
           FROM APPOINTMENT_TABLE a
           JOIN PATIENT_TABLE p ON p.patient_id = a.patient_id
           WHERE a.appointment_id = ? AND p.user_id = ?
           FOR UPDATE`,
          [appointmentId, user.user_id]
        );
        if (!appts.length || appts[0].status !== 'booked') {
          const err = new Error('Only active booked appointments can be rescheduled.');
          err.status = 409;
          throw err;
        }

        const [scheds] = await conn.execute(
          `SELECT schedule_id, max_patients, (session_date < CURDATE()) AS is_past
           FROM SCHEDULE_TABLE WHERE schedule_id = ? FOR UPDATE`,
          [newScheduleId]
        );
        if (!scheds.length || Number(scheds[0].is_past) === 1) {
          const err = new Error('Target schedule is unavailable or in the past.');
          err.status = 400;
          throw err;
        }

        const [countRows] = await conn.execute(
          `SELECT COUNT(*) AS active_count FROM APPOINTMENT_TABLE
           WHERE schedule_id = ? AND status IN ('booked','checked-in','completed')`,
          [newScheduleId]
        );
        if (Number(countRows[0].active_count) >= Number(scheds[0].max_patients)) {
          const err = new Error('Target session is already full.');
          err.status = 409;
          throw err;
        }

        await conn.execute('UPDATE APPOINTMENT_TABLE SET schedule_id = ? WHERE appointment_id = ?', [newScheduleId, appointmentId]);
        await logActivity(conn, {
          userId: user.user_id,
          action: 'EDIT',
          tableName: 'APPOINTMENT_TABLE',
          recordId: appointmentId,
          details: `Patient rescheduled appointment #${appointmentId} to schedule #${newScheduleId}`,
        });
        return { ok: true, appointment_id: appointmentId, schedule_id: newScheduleId };
      });

      res.status(200).json(rescheduled);
      return;
    }

    if (action === 'mark_notifications_read') {
      await pool.execute('UPDATE NOTIFICATION_TABLE SET is_read = TRUE WHERE user_id = ?', [user.user_id]);
      res.status(200).json({ ok: true });
      return;
    }

    res.status(400).json({ error: 'Unknown patient action.' });
  } catch (err) {
    const status = err.status || 500;
    if (status >= 500) console.error('[api/patient POST]', err.message);
    res.status(status).json({ error: status >= 500 ? 'Unable to process request.' : err.message });
  }
};
