const crypto = require('crypto');

const SESSION_COOKIE = 'icarely_session';
const SESSION_TTL_SECONDS = 8 * 60 * 60; // 8 hours
const SCRYPT_KEYLEN = 64;

const ROLE_REDIRECTS = {
  admin: '/pages/admin.html',
  receptionist: '/pages/reception.html',
  doctor: '/pages/doctor.html',
  patient: '/pages/patient.html',
};

function getJwtSecret() {
  const secret = (process.env.JWT_SECRET || '').trim();
  if (!secret || secret.length < 16) {
    throw new Error('Server auth is not configured (missing strong JWT_SECRET).');
  }
  return secret;
}

/**
 * Hashes a plaintext password using salted scrypt (memory-hard KDF).
 * Format: scrypt$<saltHex>$<derivedKeyHex>
 */
function hashPassword(plain) {
  return new Promise((resolve, reject) => {
    const salt = crypto.randomBytes(16).toString('hex');
    crypto.scrypt(String(plain), salt, SCRYPT_KEYLEN, (err, derivedKey) => {
      if (err) return reject(err);
      resolve(`scrypt$${salt}$${derivedKey.toString('hex')}`);
    });
  });
}

/**
 * Verifies a password against a stored scrypt hash.
 * Also supports legacy unsalted SHA-256 hashes from initial seed data and flags needsUpgrade = true.
 */
function verifyPassword(plain, storedHash) {
  return new Promise((resolve, reject) => {
    if (!plain || !storedHash) {
      return resolve({ valid: false, needsUpgrade: false });
    }

    if (storedHash.startsWith('scrypt$')) {
      const parts = storedHash.split('$');
      if (parts.length !== 3) return resolve({ valid: false, needsUpgrade: false });
      const [, salt, expectedHex] = parts;
      const expectedBuf = Buffer.from(expectedHex, 'hex');
      crypto.scrypt(String(plain), salt, expectedBuf.length, (err, derivedKey) => {
        if (err) return reject(err);
        const valid =
          derivedKey.length === expectedBuf.length &&
          crypto.timingSafeEqual(derivedKey, expectedBuf);
        resolve({ valid, needsUpgrade: false });
      });
      return;
    }

    // Legacy 64-char hex SHA-256 hash compatibility (auto-upgraded to scrypt on login)
    if (/^[a-f0-9]{64}$/i.test(storedHash)) {
      const candidate = crypto.createHash('sha256').update(String(plain)).digest('hex');
      const a = Buffer.from(candidate, 'hex');
      const b = Buffer.from(storedHash.toLowerCase(), 'hex');
      const valid = a.length === b.length && crypto.timingSafeEqual(a, b);
      return resolve({ valid, needsUpgrade: valid });
    }

    resolve({ valid: false, needsUpgrade: false });
  });
}

function base64UrlEncode(input) {
  return Buffer.from(input)
    .toString('base64')
    .replace(/=/g, '')
    .replace(/\+/g, '-')
    .replace(/\//g, '_');
}

function base64UrlDecode(str) {
  const padded = str.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - (str.length % 4)) % 4);
  return Buffer.from(padded, 'base64').toString('utf8');
}

function signSession(payload) {
  const secret = getJwtSecret();
  const header = base64UrlEncode(JSON.stringify({ alg: 'HS256', typ: 'JWT' }));
  const now = Math.floor(Date.now() / 1000);
  const body = base64UrlEncode(
    JSON.stringify({
      ...payload,
      iat: now,
      exp: now + SESSION_TTL_SECONDS,
    })
  );
  const sig = crypto
    .createHmac('sha256', secret)
    .update(`${header}.${body}`)
    .digest('base64')
    .replace(/=/g, '')
    .replace(/\+/g, '-')
    .replace(/\//g, '_');

  return `${header}.${body}.${sig}`;
}

function verifySession(token) {
  if (!token || typeof token !== 'string') return null;
  const parts = token.split('.');
  if (parts.length !== 3) return null;

  try {
    const secret = getJwtSecret();
    const [header, body, sig] = parts;
    const expected = crypto
      .createHmac('sha256', secret)
      .update(`${header}.${body}`)
      .digest('base64')
      .replace(/=/g, '')
      .replace(/\+/g, '-')
      .replace(/\//g, '_');

    const sigBuf = Buffer.from(sig);
    const expBuf = Buffer.from(expected);
    if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
      return null;
    }

    const payload = JSON.parse(base64UrlDecode(body));
    const now = Math.floor(Date.now() / 1000);
    if (!payload.exp || payload.exp < now) return null;
    return payload;
  } catch (_) {
    return null;
  }
}

function parseCookies(cookieHeader) {
  const out = {};
  if (!cookieHeader) return out;
  for (const part of cookieHeader.split(';')) {
    const idx = part.indexOf('=');
    if (idx === -1) continue;
    const key = part.slice(0, idx).trim();
    const val = decodeURIComponent(part.slice(idx + 1).trim());
    out[key] = val;
  }
  return out;
}

function getSessionUser(req) {
  const cookies = parseCookies(req.headers && req.headers.cookie);
  const token = cookies[SESSION_COOKIE];
  if (!token) return null;
  return verifySession(token);
}

function setSessionCookie(res, token) {
  const isProd = process.env.NODE_ENV === 'production' || Boolean(process.env.VERCEL);
  const attrs = [
    `${SESSION_COOKIE}=${encodeURIComponent(token)}`,
    'HttpOnly',
    'Path=/',
    'SameSite=Lax',
    `Max-Age=${SESSION_TTL_SECONDS}`,
  ];
  if (isProd) attrs.push('Secure');
  res.setHeader('Set-Cookie', attrs.join('; '));
}

function clearSessionCookie(res) {
  const isProd = process.env.NODE_ENV === 'production' || Boolean(process.env.VERCEL);
  const attrs = [
    `${SESSION_COOKIE}=`,
    'HttpOnly',
    'Path=/',
    'SameSite=Lax',
    'Max-Age=0',
  ];
  if (isProd) attrs.push('Secure');
  res.setHeader('Set-Cookie', attrs.join('; '));
}

/**
 * Enforces authentication and optional role-based access control (RBAC).
 * Returns the verified session user or sends 401/403 and returns null.
 */
function requireAuth(req, res, allowedRoles = null) {
  const user = getSessionUser(req);
  if (!user) {
    res.status(401).json({ error: 'Authentication required. Please sign in.' });
    return null;
  }
  if (Array.isArray(allowedRoles) && !allowedRoles.includes(user.role)) {
    res.status(403).json({ error: 'Forbidden: insufficient role permissions.' });
    return null;
  }
  return user;
}

/**
 * Writes an audit entry into ACTIVITY_LOG_TABLE (RA 10173 compliance).
 */
async function logActivity(executor, { userId, action, tableName, recordId = null, details = null }) {
  if (!userId) return;
  await executor.execute(
    `INSERT INTO ACTIVITY_LOG_TABLE (user_id, action, table_name, record_id, details)
     VALUES (?, ?, ?, ?, ?)`,
    [
      Number(userId),
      String(action).slice(0, 50),
      String(tableName).slice(0, 50),
      recordId !== null && recordId !== undefined ? Number(recordId) : null,
      details ? String(details).slice(0, 255) : null,
    ]
  );
}

module.exports = {
  ROLE_REDIRECTS,
  hashPassword,
  verifyPassword,
  signSession,
  verifySession,
  getSessionUser,
  setSessionCookie,
  clearSessionCookie,
  requireAuth,
  logActivity,
};
