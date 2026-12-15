const { withTransaction } = require('./_lib/db');
const { requireAuth, logActivity } = require('./_lib/auth');

function createHttpError(status, message) {
  const err = new Error(message);
  err.status = status;
  return err;
}

module.exports = async (req, res) => {
  if (req.method !== 'POST') {
    res.status(405).json({ error: 'Method not allowed' });
    return;
  }

  // Only receptionists and admins can physically check in patients and issue queue tickets
  const user = requireAuth(req, res, ['receptionist', 'admin']);
  if (!user) return;

  const appointmentId = Number((req.body || {}).appointment_id);
  if (!Number.isInteger(appointmentId) || appointmentId <= 0) {
    res.status(400).json({ error: 'A valid appointment_id is required.' });
    return;
  }

  try {
    const result = await withTransaction(async (conn) => {
      // 1. Lock the appointment row
      const [appts] = await conn.execute(
        `SELECT a.appointment_id, a.schedule_id, a.patient_id, a.status, p.user_id AS patient_user_id
         FROM APPOINTMENT_TABLE a
         JOIN PATIENT_TABLE p ON p.patient_id = a.patient_id
         WHERE a.appointment_id = ?
         FOR UPDATE`,
        [appointmentId]
      );

      if (!appts.length) {
        throw createHttpError(404, 'Appointment not found.');
      }

      const appt = appts[0];
      if (appt.status !== 'booked') {
        throw createHttpError(409, `Cannot check in an appointment with status "${appt.status}".`);
      }

      // 2. Lock the parent schedule row to guarantee unique sequential queue_no per session (fixes T13)
      const [schedules] = await conn.execute(
        'SELECT schedule_id, avg_consult_minutes FROM SCHEDULE_TABLE WHERE schedule_id = ? FOR UPDATE',
        [appt.schedule_id]
      );
      const avgConsultMinutes = Number(schedules[0]?.avg_consult_minutes || 15);

      // 3. Ensure no ticket already exists for this appointment
      const [existingTicket] = await conn.execute(
        'SELECT ticket_id FROM QUEUE_TICKET_TABLE WHERE appointment_id = ? LIMIT 1',
        [appointmentId]
      );
      if (existingTicket.length) {
        throw createHttpError(409, 'A queue ticket has already been issued for this appointment.');
      }

      // 4. Compute next queue_no starting at 1 per schedule_id + count waiting patients ahead
      const [queueStats] = await conn.execute(
        `SELECT
           COALESCE(MAX(q.queue_no), 0) + 1 AS next_queue_no,
           SUM(CASE WHEN q.queue_status IN ('waiting', 'serving') THEN 1 ELSE 0 END) AS ahead_count
         FROM QUEUE_TICKET_TABLE q
         JOIN APPOINTMENT_TABLE a ON a.appointment_id = q.appointment_id
         WHERE a.schedule_id = ?`,
        [appt.schedule_id]
      );

      const queueNo = Number(queueStats[0].next_queue_no);
      const waitingAhead = Number(queueStats[0].ahead_count || 0);
      const estimatedWaitMinutes = waitingAhead * avgConsultMinutes;

      // 5. Issue queue ticket and transition appointment status to checked-in
      const [insertedTicket] = await conn.execute(
        `INSERT INTO QUEUE_TICKET_TABLE (appointment_id, queue_no, queue_status)
         VALUES (?, ?, 'waiting')`,
        [appointmentId, queueNo]
      );
      const ticketId = Number(insertedTicket.insertId);

      await conn.execute(
        `UPDATE APPOINTMENT_TABLE SET status = 'checked-in' WHERE appointment_id = ?`,
        [appointmentId]
      );

      // 6. Send in-app notification if the patient has an account
      if (appt.patient_user_id) {
        await conn.execute(
          `INSERT INTO NOTIFICATION_TABLE (user_id, title, message, channel)
           VALUES (?, ?, ?, 'in-app')`,
          [
            appt.patient_user_id,
            'Queue Ticket Issued',
            `You are Queue #${queueNo}. Estimated wait time: ~${estimatedWaitMinutes} minutes.`,
          ]
        );
      }

      // 7. Audit log
      await logActivity(conn, {
        userId: user.user_id,
        action: 'ADD',
        tableName: 'QUEUE_TICKET_TABLE',
        recordId: ticketId,
        details: `Checked in appointment ${appointmentId} as queue #${queueNo} (schedule ${appt.schedule_id})`,
      });

      return {
        ticket_id: ticketId,
        appointment_id: appointmentId,
        schedule_id: Number(appt.schedule_id),
        queue_no: queueNo,
        queue_status: 'waiting',
        waiting_ahead: waitingAhead,
        estimated_wait_minutes: estimatedWaitMinutes,
      };
    });

    res.status(201).json(result);
  } catch (err) {
    const status = err.status || 500;
    if (status >= 500) console.error('[checkin] error:', err.message);
    res.status(status).json({ error: status >= 500 ? 'Unable to issue queue ticket right now.' : err.message });
  }
};
