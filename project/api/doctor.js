const { getPool, withTransaction } = require('./_lib/db');
const { requireAuth, logActivity } = require('./_lib/auth');

function httpError(status, message) {
  const err = new Error(message);
  err.status = status;
  return err;
}

module.exports = async (req, res) => {
  const user = requireAuth(req, res, ['doctor', 'admin']);
  if (!user) return;

  const pool = getPool();

  if (req.method === 'GET') {
    try {
      const [docRows] = await pool.execute(
        'SELECT doctor_id, full_name, specialization, license_no FROM DOCTOR_TABLE WHERE user_id = ? LIMIT 1',
        [user.user_id]
      );
      const doctor = docRows[0] || null;
      const doctorFilter = doctor ? 'WHERE s.doctor_id = ?' : '';
      const filterParams = doctor ? [doctor.doctor_id] : [];

      const [[queue], [medicines], [consultations], [labs]] = await Promise.all([
        pool.execute(
          `SELECT q.ticket_id, q.appointment_id, q.queue_no, q.queue_status, q.checked_in_at,
                  a.schedule_id, a.patient_id,
                  p.full_name AS patient_name, p.birth_date, p.sex, p.allergies,
                  DATE_FORMAT(s.session_date, '%Y-%m-%d') AS session_date,
                  TIME_FORMAT(s.start_time, '%H:%i') AS start_time,
                  s.avg_consult_minutes
           FROM QUEUE_TICKET_TABLE q
           JOIN APPOINTMENT_TABLE a ON a.appointment_id = q.appointment_id
           JOIN PATIENT_TABLE p ON p.patient_id = a.patient_id
           JOIN SCHEDULE_TABLE s ON s.schedule_id = a.schedule_id
           ${doctorFilter}
           ORDER BY FIELD(q.queue_status, 'serving', 'waiting', 'done'), q.queue_no ASC
           LIMIT 50`,
          filterParams
        ),
        pool.execute('SELECT medicine_id, generic_name, brand_name, dosage_form, strength FROM MEDICINE_TABLE ORDER BY generic_name ASC'),
        pool.execute(
          `SELECT c.consultation_id, c.appointment_id, p.full_name AS patient_name,
                  c.chief_complaint, c.blood_pressure, c.temperature, c.weight_kg, c.diagnosis, c.consulted_at
           FROM CONSULTATION_TABLE c
           JOIN APPOINTMENT_TABLE a ON a.appointment_id = c.appointment_id
           JOIN PATIENT_TABLE p ON p.patient_id = a.patient_id
           ${doctor ? 'WHERE c.doctor_id = ?' : ''}
           ORDER BY c.consulted_at DESC LIMIT 25`,
          filterParams
        ),
        pool.execute(
          `SELECT l.lab_request_id, l.consultation_id, p.full_name AS patient_name,
                  l.test_name, l.lab_status, l.result_summary, l.requested_at, l.completed_at
           FROM LAB_REQUEST_TABLE l
           JOIN CONSULTATION_TABLE c ON c.consultation_id = l.consultation_id
           JOIN APPOINTMENT_TABLE a ON a.appointment_id = c.appointment_id
           JOIN PATIENT_TABLE p ON p.patient_id = a.patient_id
           ${doctor ? 'WHERE c.doctor_id = ?' : ''}
           ORDER BY l.requested_at DESC LIMIT 25`,
          filterParams
        ),
      ]);

      res.status(200).json({ user, doctor, queue, medicines, consultations, labs });
    } catch (err) {
      console.error('[api/doctor GET]', err.message);
      res.status(500).json({ error: 'Unable to load doctor workspace.' });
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
    if (action === 'update_queue_status') {
      const ticketId = Number(body.ticket_id);
      const nextStatus = String(body.queue_status || '').trim();
      if (!ticketId || !['waiting', 'serving', 'done'].includes(nextStatus)) {
        throw httpError(400, 'Valid ticket_id and queue_status (waiting, serving, done) are required.');
      }

      await withTransaction(async (conn) => {
        const [rows] = await conn.execute(
          `SELECT q.ticket_id, q.appointment_id, q.queue_no, a.schedule_id
           FROM QUEUE_TICKET_TABLE q
           JOIN APPOINTMENT_TABLE a ON a.appointment_id = q.appointment_id
           WHERE q.ticket_id = ?
           FOR UPDATE`,
          [ticketId]
        );
        if (!rows.length) throw httpError(404, 'Queue ticket not found.');
        const current = rows[0];

        await conn.execute('UPDATE QUEUE_TICKET_TABLE SET queue_status = ? WHERE ticket_id = ?', [nextStatus, ticketId]);
        if (nextStatus === 'done') {
          await conn.execute(`UPDATE APPOINTMENT_TABLE SET status = 'completed' WHERE appointment_id = ?`, [current.appointment_id]);
        }

        // Notify the next waiting patient in this session that their turn is near
        if (nextStatus === 'serving' || nextStatus === 'done') {
          const [nextWaiting] = await conn.execute(
            `SELECT q.queue_no, p.user_id
             FROM QUEUE_TICKET_TABLE q
             JOIN APPOINTMENT_TABLE a ON a.appointment_id = q.appointment_id
             JOIN PATIENT_TABLE p ON p.patient_id = a.patient_id
             WHERE a.schedule_id = ?
               AND q.queue_status = 'waiting'
               AND q.ticket_id <> ?
             ORDER BY q.queue_no ASC
             LIMIT 1`,
            [current.schedule_id, ticketId]
          );
          if (nextWaiting.length && nextWaiting[0].user_id) {
            await conn.execute(
              `INSERT INTO NOTIFICATION_TABLE (user_id, title, message, channel)
               VALUES (?, 'Your Turn Is Near', ?, 'in-app')`,
              [nextWaiting[0].user_id, `Queue #${nextWaiting[0].queue_no}: please prepare to proceed to the consultation room.`]
            );
          }
        }

        await logActivity(conn, {
          userId: user.user_id,
          action: 'EDIT',
          tableName: 'QUEUE_TICKET_TABLE',
          recordId: ticketId,
          details: `Updated queue ticket #${ticketId} status to ${nextStatus}`,
        });
      });

      res.status(200).json({ ok: true });
      return;
    }

    if (action === 'save_consultation') {
      const appointmentId = Number(body.appointment_id);
      const chiefComplaint = String(body.chief_complaint || '').trim();
      const bloodPressure = String(body.blood_pressure || '').trim() || null;
      const temperature = body.temperature ? Number(body.temperature) : null;
      const weightKg = body.weight_kg ? Number(body.weight_kg) : null;
      const diagnosis = String(body.diagnosis || '').trim() || null;
      const doctorNotes = String(body.doctor_notes || '').trim() || null;
      const rxInstructions = String(body.rx_instructions || '').trim() || null;
      const rxItems = Array.isArray(body.rx_items) ? body.rx_items : [];
      const labTestName = String(body.lab_test_name || '').trim() || null;

      if (!appointmentId || !chiefComplaint) {
        throw httpError(400, 'appointment_id and chief_complaint are required.');
      }

      const saved = await withTransaction(async (conn) => {
        const [appts] = await conn.execute(
          `SELECT a.appointment_id, s.doctor_id
           FROM APPOINTMENT_TABLE a
           JOIN SCHEDULE_TABLE s ON s.schedule_id = a.schedule_id
           WHERE a.appointment_id = ? FOR UPDATE`,
          [appointmentId]
        );
        if (!appts.length) throw httpError(404, 'Appointment not found.');

        const [docRows] = await conn.execute('SELECT doctor_id FROM DOCTOR_TABLE WHERE user_id = ? LIMIT 1', [user.user_id]);
        const doctorId = docRows.length ? Number(docRows[0].doctor_id) : Number(appts[0].doctor_id);

        const [cons] = await conn.execute(
          `INSERT INTO CONSULTATION_TABLE
             (appointment_id, doctor_id, chief_complaint, blood_pressure, temperature, weight_kg, diagnosis, doctor_notes)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
          [appointmentId, doctorId, chiefComplaint, bloodPressure, temperature, weightKg, diagnosis, doctorNotes]
        );
        const consultationId = Number(cons.insertId);

        let prescriptionId = null;
        if (rxItems.length) {
          const [rx] = await conn.execute(
            'INSERT INTO PRESCRIPTION_TABLE (consultation_id, instructions) VALUES (?, ?)',
            [consultationId, rxInstructions]
          );
          prescriptionId = Number(rx.insertId);
          for (const item of rxItems) {
            await conn.execute(
              `INSERT INTO PRESCRIPTION_ITEM_TABLE (prescription_id, medicine_id, dosage, frequency, duration_days, quantity)
               VALUES (?, ?, ?, ?, ?, ?)`,
              [
                prescriptionId,
                Number(item.medicine_id),
                String(item.dosage || '1 dose').trim(),
                String(item.frequency || 'Once daily').trim(),
                Math.max(1, Number(item.duration_days || 1)),
                Math.max(1, Number(item.quantity || 1)),
              ]
            );
          }
        }

        let labRequestId = null;
        if (labTestName) {
          const [lab] = await conn.execute(
            `INSERT INTO LAB_REQUEST_TABLE (consultation_id, test_name, lab_status) VALUES (?, ?, 'requested')`,
            [consultationId, labTestName]
          );
          labRequestId = Number(lab.insertId);
        }

        await logActivity(conn, {
          userId: user.user_id,
          action: 'ADD',
          tableName: 'CONSULTATION_TABLE',
          recordId: consultationId,
          details: `Recorded consultation #${consultationId} for appointment #${appointmentId}`,
        });

        return { consultation_id: consultationId, prescription_id: prescriptionId, lab_request_id: labRequestId };
      });

      res.status(201).json(saved);
      return;
    }

    if (action === 'update_lab_status') {
      const labRequestId = Number(body.lab_request_id);
      const labStatus = String(body.lab_status || '').trim();
      const resultSummary = String(body.result_summary || '').trim() || null;
      const resultFile = String(body.result_file || '').trim() || null;

      if (!labRequestId || !['requested', 'in progress', 'completed'].includes(labStatus)) {
        throw httpError(400, 'Valid lab_request_id and lab_status (requested, in progress, completed) are required.');
      }

      await pool.execute(
        `UPDATE LAB_REQUEST_TABLE
         SET lab_status = ?,
             result_summary = COALESCE(?, result_summary),
             result_file = COALESCE(?, result_file),
             completed_at = CASE WHEN ? = 'completed' THEN NOW() ELSE completed_at END
         WHERE lab_request_id = ?`,
        [labStatus, resultSummary, resultFile, labStatus, labRequestId]
      );
      await logActivity(pool, {
        userId: user.user_id,
        action: 'EDIT',
        tableName: 'LAB_REQUEST_TABLE',
        recordId: labRequestId,
        details: `Updated lab request #${labRequestId} to ${labStatus}`,
      });
      res.status(200).json({ ok: true, lab_request_id: labRequestId, lab_status: labStatus });
      return;
    }

    res.status(400).json({ error: 'Unknown doctor action.' });
  } catch (err) {
    const status = err.status || 500;
    if (status >= 500) console.error('[api/doctor POST]', err.message);
    res.status(status).json({ error: status >= 500 ? 'Doctor action failed.' : err.message });
  }
};
