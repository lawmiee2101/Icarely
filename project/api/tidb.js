const crypto = require('crypto');
const { getPool } = require('./_lib/db');

// Read-only public catalog endpoints only.
// All writes & authentication are handled by dedicated transactional /api/* routes.
const ALLOWED = {
  doctors: 'GET',
  schedules: 'GET',
};

const hash = (algorithm, text) => {
  const type = /sha-?256/i.test(algorithm || '') ? 'sha256' : 'md5';
  return crypto.createHash(type).update(text).digest('hex');
};

function parseDigest(header) {
  const out = {};
  const re = /(\w+)=(?:"([^"]*)"|([^\s,]+))/g;
  let m;
  while ((m = re.exec(header || ''))) {
    out[m[1]] = m[2] !== undefined ? m[2] : m[3];
  }
  return out;
}

function digestHeader(challenge, method, uri, user, pass) {
  const c = parseDigest(challenge);
  const algorithm = c.algorithm || 'MD5';
  const qop = (c.qop || '').split(',').map((q) => q.trim()).includes('auth') ? 'auth' : '';
  const nc = '00000001';
  const cnonce = crypto.randomBytes(8).toString('hex');

  let ha1 = hash(algorithm, `${user}:${c.realm}:${pass}`);
  if (/-sess$/i.test(algorithm)) ha1 = hash(algorithm, `${ha1}:${c.nonce}:${cnonce}`);
  const ha2 = hash(algorithm, `${method}:${uri}`);
  const response = qop
    ? hash(algorithm, `${ha1}:${c.nonce}:${nc}:${cnonce}:${qop}:${ha2}`)
    : hash(algorithm, `${ha1}:${c.nonce}:${ha2}`);

  let h = `Digest username="${user}", realm="${c.realm}", nonce="${c.nonce}", uri="${uri}", response="${response}"`;
  if (c.algorithm) h += `, algorithm=${c.algorithm}`;
  if (qop) h += `, qop=${qop}, nc=${nc}, cnonce="${cnonce}"`;
  if (c.opaque) h += `, opaque="${c.opaque}"`;
  return h;
}

async function queryDirectMysql(endpoint) {
  const pool = getPool();
  if (endpoint === 'doctors') {
    const [rows] = await pool.execute(
      `SELECT d.doctor_id, d.full_name, d.specialization, d.license_no, d.contact_no
       FROM DOCTOR_TABLE d
       JOIN USER_TABLE u ON u.user_id = d.user_id
       WHERE u.account_status = 'active'
       ORDER BY d.doctor_id ASC`
    );
    return rows;
  }

  if (endpoint === 'schedules') {
    const [rows] = await pool.execute(
      `SELECT
         s.schedule_id,
         s.doctor_id,
         DATE_FORMAT(s.session_date, '%Y-%m-%d') AS session_date,
         TIME_FORMAT(s.start_time, '%H:%i:%s') AS start_time,
         TIME_FORMAT(s.end_time, '%H:%i:%s') AS end_time,
         s.max_patients,
         s.avg_consult_minutes,
         COUNT(CASE WHEN a.status IN ('booked', 'checked-in', 'completed') THEN 1 END) AS booked_count
       FROM SCHEDULE_TABLE s
       LEFT JOIN APPOINTMENT_TABLE a ON a.schedule_id = s.schedule_id
       GROUP BY s.schedule_id, s.doctor_id, s.session_date, s.start_time, s.end_time, s.max_patients, s.avg_consult_minutes
       ORDER BY s.session_date ASC, s.start_time ASC`
    );
    return rows;
  }

  return [];
}

async function callDataService(endpoint, method, params) {
  const base = (process.env.TIDB_APP_URL || '').trim();
  const user = (process.env.TIDB_PUBLIC_KEY || '').trim();
  const pass = (process.env.TIDB_PRIVATE_KEY || '').trim();

  let url = `${base}/endpoint/${endpoint}`;
  if (method === 'GET' && params && Object.keys(params).length) {
    url += `?${new URLSearchParams(params)}`;
  }

  const options = { method, headers: { 'Content-Type': 'application/json' } };
  const first = await fetch(url, options);
  if (first.status !== 401) return first;

  const challenge = first.headers.get('www-authenticate');
  const uri = new URL(url).pathname + new URL(url).search;
  options.headers.Authorization = digestHeader(challenge, method, uri, user, pass);
  return fetch(url, options);
}

module.exports = async (req, res) => {
  if (req.method === 'GET') {
    res.status(200).json({
      ok: true,
      hasDirectDb: Boolean(process.env.TIDB_HOST && process.env.TIDB_USER && process.env.TIDB_PASSWORD),
      hasDataService: Boolean(process.env.TIDB_APP_URL && process.env.TIDB_PUBLIC_KEY && process.env.TIDB_PRIVATE_KEY),
    });
    return;
  }

  if (req.method !== 'POST') {
    res.status(405).json({ error: 'Method not allowed' });
    return;
  }

  const { endpoint, params } = req.body || {};
  const method = ALLOWED[endpoint];

  if (!method) {
    res.status(400).json({ error: 'Endpoint not allowed on public read proxy.' });
    return;
  }

  try {
    // Prefer direct TiDB MySQL connection when configured
    if (process.env.TIDB_HOST && process.env.TIDB_USER && process.env.TIDB_PASSWORD) {
      const rows = await queryDirectMysql(endpoint);
      res.status(200).json({ data: { rows } });
      return;
    }

    // Fallback to TiDB Cloud Data Service
    const r = await callDataService(endpoint, method, params);
    if (r.status === 401) {
      console.error('[api/tidb] TiDB Data Service rejected credentials for endpoint:', endpoint);
      res.status(502).json({ error: 'Database upstream authentication failed.' });
      return;
    }

    const text = await r.text();
    res.status(r.status).setHeader('Content-Type', 'application/json').send(text);
  } catch (err) {
    console.error('[api/tidb] error:', err.message);
    res.status(500).json({ error: 'Unable to fetch clinic data right now.' });
  }
};
