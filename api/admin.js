const { getPool, withTransaction } = require('./_lib/db');
const { requireAuth, hashPassword, logActivity } = require('./_lib/auth');

function httpError(status, message) {
  const err = new Error(message);
  err.status = status;
  return err;
}

module.exports = async (req, res) => {
  const user = requireAuth(req, res, ['admin']);
  if (!user) return;

  if (req.method === 'GET') {
    try {
      const pool = getPool();
      const [
        [users],
        [doctors],
        [schedules],
        [services],
        [medicines],
        [suppliers],
        [inventory],
        [logs],
        [notifications],
        [stats],
      ] = await Promise.all([
        pool.execute(
          `SELECT user_id, username, email, role, account_status, created_at
           FROM USER_TABLE ORDER BY user_id DESC LIMIT 100`
        ),
        pool.execute(
          `SELECT d.doctor_id, d.user_id, d.full_name, d.specialization, d.license_no, d.contact_no, u.account_status
           FROM DOCTOR_TABLE d JOIN USER_TABLE u ON u.user_id = d.user_id ORDER BY d.doctor_id ASC`
        ),
        pool.execute(
          `SELECT s.schedule_id, s.doctor_id, d.full_name AS doctor_name,
                  DATE_FORMAT(s.session_date, '%Y-%m-%d') AS session_date,
                  TIME_FORMAT(s.start_time, '%H:%i') AS start_time,
                  TIME_FORMAT(s.end_time, '%H:%i') AS end_time,
                  s.max_patients, s.avg_consult_minutes,
                  COUNT(CASE WHEN a.status IN ('booked','checked-in','completed') THEN 1 END) AS booked_count
           FROM SCHEDULE_TABLE s
           JOIN DOCTOR_TABLE d ON d.doctor_id = s.doctor_id
           LEFT JOIN APPOINTMENT_TABLE a ON a.schedule_id = s.schedule_id
           GROUP BY s.schedule_id, s.doctor_id, d.full_name, s.session_date, s.start_time, s.end_time, s.max_patients, s.avg_consult_minutes
           ORDER BY s.session_date DESC, s.start_time ASC LIMIT 50`
        ),
        pool.execute('SELECT service_id, service_name, description, price, is_active FROM SERVICE_TABLE ORDER BY service_id ASC'),
        pool.execute('SELECT medicine_id, generic_name, brand_name, dosage_form, strength FROM MEDICINE_TABLE ORDER BY medicine_id ASC'),
        pool.execute('SELECT supplier_id, supplier_name, contact_person, contact_no, email FROM SUPPLIER_TABLE ORDER BY supplier_id ASC'),
        pool.execute(
          `SELECT item_id, medicine_id, item_name, category, unit, qty_on_hand, unit_cost, storage_location
           FROM INVENTORY_ITEM_TABLE ORDER BY qty_on_hand ASC, item_id ASC`
        ),
        pool.execute(
          `SELECT l.log_id, l.user_id, u.username, l.action, l.table_name, l.record_id, l.details, l.logged_at
           FROM ACTIVITY_LOG_TABLE l
           JOIN USER_TABLE u ON u.user_id = l.user_id
           ORDER BY l.logged_at DESC, l.log_id DESC LIMIT 40`
        ),
        pool.execute(
          `SELECT notification_id, title, message, channel, is_read, sent_at
           FROM NOTIFICATION_TABLE
           WHERE user_id = ?
           ORDER BY sent_at DESC LIMIT 20`,
          [user.user_id]
        ),
        pool.execute(
          `SELECT
             (SELECT COUNT(*) FROM PATIENT_TABLE) AS total_patients,
             (SELECT COUNT(*) FROM APPOINTMENT_TABLE WHERE status IN ('booked','checked-in')) AS active_appointments,
             (SELECT COALESCE(SUM(amount_paid), 0) FROM PAYMENT_TABLE) AS total_revenue,
             (SELECT COUNT(*) FROM INVENTORY_ITEM_TABLE WHERE qty_on_hand <= ?) AS low_stock_count`,
          [Number(process.env.LOW_STOCK_THRESHOLD || 10)]
        ),
      ]);

      res.status(200).json({
        user,
        stats: stats[0],
        users,
        doctors,
        schedules,
        services,
        medicines,
        suppliers,
        inventory,
        logs,
        notifications,
      });
    } catch (err) {
      console.error('[api/admin GET]', err.message);
      res.status(500).json({ error: 'Unable to load admin dashboard data.' });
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
    if (action === 'create_user') {
      const username = String(body.username || '').trim();
      const email = String(body.email || '').trim();
      const password = String(body.password || '');
      const role = String(body.role || '').trim();

      if (!username || !email || password.length < 6 || !['admin', 'receptionist', 'doctor', 'patient'].includes(role)) {
        throw httpError(400, 'Username, email, valid role, and password (min 6 chars) are required.');
      }

      const passwordHash = await hashPassword(password);

      const created = await withTransaction(async (conn) => {
        let userId;
        try {
          const [resUser] = await conn.execute(
            `INSERT INTO USER_TABLE (username, password_hash, email, role, account_status)
             VALUES (?, ?, ?, ?, 'active')`,
            [username, passwordHash, email, role]
          );
          userId = Number(resUser.insertId);
        } catch (err) {
          if (err.code === 'ER_DUP_ENTRY') throw httpError(409, 'Username already exists.');
          throw err;
        }

        if (role === 'doctor') {
          const fullName = String(body.full_name || '').trim();
          const specialization = String(body.specialization || '').trim();
          const licenseNo = String(body.license_no || '').trim();
          const contactNo = String(body.contact_no || '').trim();
          if (!fullName || !specialization || !licenseNo || !contactNo) {
            throw httpError(400, 'Doctor accounts require full_name, specialization, license_no, and contact_no.');
          }
          await conn.execute(
            `INSERT INTO DOCTOR_TABLE (user_id, full_name, specialization, license_no, contact_no)
             VALUES (?, ?, ?, ?, ?)`,
            [userId, fullName, specialization, licenseNo, contactNo]
          );
        }

        await logActivity(conn, {
          userId: user.user_id,
          action: 'ADD',
          tableName: 'USER_TABLE',
          recordId: userId,
          details: `Provisioned ${role} account "${username}"`,
        });

        return { user_id: userId, username, role };
      });

      res.status(201).json(created);
      return;
    }

    if (action === 'toggle_user_status') {
      const targetUserId = Number(body.user_id);
      const nextStatus = body.account_status === 'inactive' ? 'inactive' : 'active';
      if (!targetUserId || targetUserId === user.user_id) {
        throw httpError(400, 'Cannot modify your own account status.');
      }
      const pool = getPool();
      await pool.execute('UPDATE USER_TABLE SET account_status = ? WHERE user_id = ?', [nextStatus, targetUserId]);
      await logActivity(pool, {
        userId: user.user_id,
        action: 'EDIT',
        tableName: 'USER_TABLE',
        recordId: targetUserId,
        details: `Set user #${targetUserId} status to ${nextStatus}`,
      });
      res.status(200).json({ user_id: targetUserId, account_status: nextStatus });
      return;
    }

    if (action === 'create_schedule') {
      const doctorId = Number(body.doctor_id);
      const sessionDate = String(body.session_date || '').trim();
      const startTime = String(body.start_time || '').trim();
      const endTime = String(body.end_time || '').trim();
      const maxPatients = Number(body.max_patients);
      const avgConsult = Number(body.avg_consult_minutes || 15);

      if (!doctorId || !sessionDate || !startTime || !endTime || maxPatients <= 0 || avgConsult <= 0) {
        throw httpError(400, 'All schedule fields are required and must be positive.');
      }
      if (endTime <= startTime) {
        throw httpError(400, 'End time must be after start time.');
      }

      const pool = getPool();
      const [inserted] = await pool.execute(
        `INSERT INTO SCHEDULE_TABLE (doctor_id, session_date, start_time, end_time, max_patients, avg_consult_minutes)
         VALUES (?, ?, ?, ?, ?, ?)`,
        [doctorId, sessionDate, startTime, endTime, maxPatients, avgConsult]
      );
      await logActivity(pool, {
        userId: user.user_id,
        action: 'ADD',
        tableName: 'SCHEDULE_TABLE',
        recordId: inserted.insertId,
        details: `Added schedule for doctor #${doctorId} on ${sessionDate}`,
      });
      res.status(201).json({ schedule_id: Number(inserted.insertId) });
      return;
    }

    if (action === 'create_service') {
      const serviceName = String(body.service_name || '').trim();
      const description = String(body.description || '').trim() || null;
      const price = Number(body.price);
      if (!serviceName || !Number.isFinite(price) || price < 0) {
        throw httpError(400, 'Service name and non-negative price are required.');
      }
      const pool = getPool();
      const [inserted] = await pool.execute(
        'INSERT INTO SERVICE_TABLE (service_name, description, price, is_active) VALUES (?, ?, ?, TRUE)',
        [serviceName, description, price]
      );
      await logActivity(pool, {
        userId: user.user_id,
        action: 'ADD',
        tableName: 'SERVICE_TABLE',
        recordId: inserted.insertId,
        details: `Created service "${serviceName}" (${price.toFixed(2)})`,
      });
      res.status(201).json({ service_id: Number(inserted.insertId) });
      return;
    }

    if (action === 'stock_adjust') {
      const itemId = Number(body.item_id);
      const supplierId = body.supplier_id ? Number(body.supplier_id) : null;
      const txnType = String(body.txn_type || '').trim();
      const quantity = Number(body.quantity);
      const expiryDate = String(body.expiry_date || '').trim() || null;
      const remarks = String(body.remarks || '').trim() || null;

      if (!itemId || !['stock-in', 'adjustment'].includes(txnType) || !Number.isInteger(quantity) || quantity === 0) {
        throw httpError(400, 'Valid item_id, txn_type (stock-in/adjustment), and non-zero integer quantity are required.');
      }

      const updated = await withTransaction(async (conn) => {
        const [rows] = await conn.execute(
          'SELECT item_id, item_name, qty_on_hand FROM INVENTORY_ITEM_TABLE WHERE item_id = ? FOR UPDATE',
          [itemId]
        );
        if (!rows.length) throw httpError(404, 'Inventory item not found.');
        const newQty = Number(rows[0].qty_on_hand) + quantity;
        if (newQty < 0) throw httpError(409, 'Adjustment would result in negative stock.');

        const [txn] = await conn.execute(
          `INSERT INTO STOCK_TRANSACTION_TABLE (item_id, supplier_id, recorded_by, txn_type, quantity, expiry_date, remarks)
           VALUES (?, ?, ?, ?, ?, ?, ?)`,
          [itemId, supplierId, user.user_id, txnType, quantity, expiryDate, remarks]
        );
        await conn.execute('UPDATE INVENTORY_ITEM_TABLE SET qty_on_hand = ? WHERE item_id = ?', [newQty, itemId]);
        await logActivity(conn, {
          userId: user.user_id,
          action: 'ADD',
          tableName: 'STOCK_TRANSACTION_TABLE',
          recordId: txn.insertId,
          details: `${txnType} (${quantity > 0 ? '+' : ''}${quantity}) for ${rows[0].item_name}`,
        });
        return { txn_id: Number(txn.insertId), qty_on_hand: newQty };
      });

      res.status(201).json(updated);
      return;
    }

    res.status(400).json({ error: 'Unknown admin action.' });
  } catch (err) {
    const status = err.status || 500;
    if (status >= 500) console.error('[api/admin POST]', err.message);
    res.status(status).json({ error: status >= 500 ? 'Admin action failed.' : err.message });
  }
};
