const { getSessionUser, ROLE_REDIRECTS } = require('../_lib/auth');

module.exports = async (req, res) => {
  if (req.method !== 'GET') {
    res.status(405).json({ error: 'Method not allowed' });
    return;
  }

  const user = getSessionUser(req);
  if (!user) {
    res.status(401).json({ error: 'Not authenticated.' });
    return;
  }

  res.status(200).json({
    user: {
      user_id: user.user_id,
      username: user.username,
      email: user.email,
      role: user.role,
    },
    redirectTo: ROLE_REDIRECTS[user.role] || '/index.html',
  });
};
