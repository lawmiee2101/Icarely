const { withTransaction } = require('./_lib/db');
const { getSessionUser, logActivity } = require('./_lib/auth');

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

  const sessionUser = getSessionUser(req);
  const body = req.body || {};

  const scheduleId = Number(body.schedule_id);
  const fullName = String(body.full_name || '').trim();
  const birthDate = String(body.birth_date || '').trim();
  const sex = String(body.sex || '').trim().toUpperCase();
  const contactNo = String(body.contact_no || '').trim();
  const address = String(body.address || '').trim() || null;
  const allergies = String(body.allergies || '').trim() || null;

  if (!Number.isInteger(scheduleId) || scheduleId <= 0) {
    res.status(400).json({ error: 'A valid schedule_id is required.' });
    return;
  }

  if (!fullName || !birthDate || !['M', 'F'].includes(sex) || !contactNo) {
    res.status(400).json({ error: 'Full name, birth date, sex (M/F), and contact number are required.' });
    return;
  }

  if (!/^\d{4}-\d{2}-\d{2}$/.test(birthDate)) {
    res.status(400).json({ error: 'Birth date must be in YYYY-MM-DD format.' });
    return;
  }

  try {
    const result = await withTransaction(async (conn) => {
      // 1. Lock the schedule row to serialize concurrent bookings for this session (fixes T06)
      const [schedules] = await conn.execute(
        `SELECT schedule_id, doctor_id, session_date, start_time, end_time, max_patients, avg_consult_minutes,
                (session_date < CURDATE()) AS is_past
         FROM SCHEDULE_TABLE
         WHERE schedule_id = ?
         FOR UPDATE`,
        [scheduleId]
      );

      if (!schedules.length) {
        throw createHttpError(404, 'Selected doctor session was not found.');
      }

      const schedule = schedules[0];
      if (Number(schedule.is_past) === 1) {
        throw createHttpError(400, 'Cannot book a doctor session in the past.');
      }

      // 2. Count active appointments atomically under the FOR UPDATE lock
      const [countRows] = await conn.execute(
        `SELECT COUNT(*) AS active_count
         FROM APPOINTMENT_TABLE
         WHERE schedule_id = ? AND status IN ('booked', 'checked-in', 'completed')`,
        [scheduleId]
      );

      const activeCount = Number(countRows[0].active_count);
      if (activeCount >= Number(schedule.max_patients)) {
        throw createHttpError(409, 'This session is already full. Please choose another session.');
      }

      // 3. Resolve or deduplicate patient record so uq_appointment(schedule_id, patient_id) works reliably
      let patientId = null;

      if (sessionUser && sessionUser.role === 'patient') {
        const [linked] = await conn.execute(
          'SELECT patient_id FROM PATIENT_TABLE WHERE user_id = ? LIMIT 1',
          [sessionUser.user_id]
        );
        if (linked.length) {
          patientId = Number(linked[0].patient_id);
        }
      }

      if (!patientId) {
        const [existing] = await conn.execute(
          `SELECT patient_id
           FROM PATIENT_TABLE
           WHERE LOWER(TRIM(full_name)) = LOWER(?)
             AND birth_date = ?
             AND TRIM(contact_no) = ?
           LIMIT 1`,
          [fullName, birthDate, contactNo]
        );

        if (existing.length) {
          patientId = Number(existing[0].patient_id);
          // Update optional address/allergies if provided
          if (address || allergies) {
            await conn.execute(
              `UPDATE PATIENT_TABLE
               SET address = COALESCE(?, address),
                   allergies = COALESCE(?, allergies)
               WHERE patient_id = ?`,
              [address, allergies, patientId]
            );
          }
        } else {
          const [insertedPatient] = await conn.execute(
            `INSERT INTO PATIENT_TABLE (user_id, full_name, birth_date, sex, contact_no, address, allergies)
             VALUES (?, ?, ?, ?, ?, ?, ?)`,
            [
              sessionUser && sessionUser.role === 'patient' ? sessionUser.user_id : null,
              fullName,
              birthDate,
              sex,
              contactNo,
              address,
              allergies,
            ]
          );
          patientId = Number(insertedPatient.insertId);
        }
      }

      // 4. Insert appointment — relies on uq_appointment(schedule_id, patient_id) to block double-booking
      let appointmentId;
      try {
        const [insertedAppt] = await conn.execute(
          `INSERT INTO APPOINTMENT_TABLE (schedule_id, patient_id, status)
           VALUES (?, ?, 'booked')`,
          [scheduleId, patientId]
        );
        appointmentId = Number(insertedAppt.insertId);
      } catch (err) {
        if (err && err.code === 'ER_DUP_ENTRY') {
          throw createHttpError(
            409,
            'You already hold an active booking for this doctor session (duplicate bookings are not allowed).'
          );
        }
        throw err;
      }

      const newCount = activeCount + 1;

      // 5. Audit log (when booked by a signed-in user)
      if (sessionUser) {
        await logActivity(conn, {
          userId: sessionUser.user_id,
          action: 'ADD',
          tableName: 'APPOINTMENT_TABLE',
          recordId: appointmentId,
          details: `Booked patient ${patientId} into schedule ${scheduleId}`,
        });
      }

      return {
        appointment_id: appointmentId,
        schedule_id: scheduleId,
        patient_id: patientId,
        booked_count: newCount,
        max_patients: Number(schedule.max_patients),
        status: 'booked',
      };
    });

    res.status(201).json(result);
  } catch (err) {
    const status = err.status || 500;
    if (status >= 500) console.error('[appointments] error:', err.message);
    res.status(status).json({ error: status >= 500 ? 'Unable to complete booking right now.' : err.message });
  }
};
