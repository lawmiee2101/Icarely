const { getPool } = require('../_lib/db');
const {
  ROLE_REDIRECTS,
  hashPassword,
  verifyPassword,
  signSession,
  setSessionCookie,
  logActivity,
} = require('../_lib/auth');

module.exports = async (req, res) => {
  if (req.method !== 'POST') {
    res.status(405).json({ error: 'Method not allowed' });
    return;
  }

  const { identifier, password } = req.body || {};
  const cleanId = String(identifier || '').trim();
  const rawPass = String(password || '');

  if (!cleanId || !rawPass) {
    res.status(400).json({ error: 'Username/email and password are required.' });
    return;
  }

  try {
    const pool = getPool();
    const [rows] = await pool.execute(
      `SELECT user_id, username, email, password_hash, role, account_status
       FROM USER_TABLE
       WHERE LOWER(username) = LOWER(?) OR LOWER(email) = LOWER(?)
       LIMIT 1`,
      [cleanId, cleanId]
    );

    if (!rows.length) {
      res.status(401).json({ error: 'Invalid username/email or password.' });
      return;
    }

    const user = rows[0];
    if (user.account_status !== 'active') {
      res.status(403).json({ error: 'This account is inactive. Please contact the clinic administrator.' });
      return;
    }

    const { valid, needsUpgrade } = await verifyPassword(rawPass, user.password_hash);
    if (!valid) {
      res.status(401).json({ error: 'Invalid username/email or password.' });
      return;
    }

    // Transparently upgrade legacy SHA-256 hashes to salted scrypt
    if (needsUpgrade) {
      const upgradedHash = await hashPassword(rawPass);
      await pool.execute(
        'UPDATE USER_TABLE SET password_hash = ? WHERE user_id = ?',
        [upgradedHash, user.user_id]
      );
    }

    const token = signSession({
      user_id: Number(user.user_id),
      username: user.username,
      email: user.email,
      role: user.role,
    });

    setSessionCookie(res, token);

    await logActivity(pool, {
      userId: user.user_id,
      action: 'LOGIN',
      tableName: 'USER_TABLE',
      recordId: user.user_id,
      details: `User ${user.username} (${user.role}) signed in`,
    });

    res.status(200).json({
      user: {
        user_id: Number(user.user_id),
        username: user.username,
        email: user.email,
        role: user.role,
      },
      redirectTo: ROLE_REDIRECTS[user.role] || '/index.html',
    });
  } catch (err) {
    console.error('[auth/login] error:', err.message);
    res.status(500).json({ error: 'Unable to sign in right now. Please try again.' });
  }
};
