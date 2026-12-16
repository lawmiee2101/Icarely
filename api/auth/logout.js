const { getPool } = require('../_lib/db');
const { getSessionUser, clearSessionCookie, logActivity } = require('../_lib/auth');

module.exports = async (req, res) => {
  if (req.method !== 'POST') {
    res.status(405).json({ error: 'Method not allowed' });
    return;
  }

  const user = getSessionUser(req);
  clearSessionCookie(res);

  if (user) {
    try {
      await logActivity(getPool(), {
        userId: user.user_id,
        action: 'LOGOUT',
        tableName: 'USER_TABLE',
        recordId: user.user_id,
        details: `User ${user.username} signed out`,
      });
    } catch (err) {
      console.warn('[auth/logout] audit log skipped:', err.message);
    }
  }

  res.status(200).json({ ok: true });
};
