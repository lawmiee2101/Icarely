// node tool for hashing
const crypto = require('crypto');

// endpoints lang na pwede tawagin ng site
const ALLOWED = {
  doctors: 'GET',
  schedules: 'GET',
  appointments: 'POST',
  login: 'POST',
};

// hash, md5 or sha256 depende sa hingi ng tidb
const hash = (algorithm, text) => {
  const type = /sha-?256/i.test(algorithm || '') ? 'sha256' : 'md5';
  return crypto.createHash(type).update(text).digest('hex');
};

//kunin reply ng tidb, kunyare may 
function parseDigest(header) {
  const out = {};
  // pattern
  const re = /(\w+)=(?:"([^"]*)"|([^\s,]+))/g;
  let m;
  while ((m = re.exec(header))) out[m[1]] = m[2] !== undefined ? m[2] : m[3];
  return out;
}

// sagot sa challenge ng tidb
function digestHeader(challenge, method, uri, user, pass) {
  // basahin challenge
  const c = parseDigest(challenge);
  const algorithm = c.algorithm || 'MD5';
  const qop = (c.qop || '').split(',').map((q) => q.trim()).includes('auth') ? 'auth' : '';
  const nc = '00000001';
  const cnonce = crypto.randomBytes(8).toString('hex');

  // scramble keys
  let ha1 = hash(algorithm, `${user}:${c.realm}:${pass}`);
  if (/-sess$/i.test(algorithm)) ha1 = hash(algorithm, `${ha1}:${c.nonce}:${cnonce}`);
  const ha2 = hash(algorithm, `${method}:${uri}`);
  const response = qop
    ? hash(algorithm, `${ha1}:${c.nonce}:${nc}:${cnonce}:${qop}:${ha2}`)
    : hash(algorithm, `${ha1}:${c.nonce}:${ha2}`);

  // buo ng sagot
  let h = `Digest username="${user}", realm="${c.realm}", nonce="${c.nonce}", uri="${uri}", response="${response}"`;
  if (c.algorithm) h += `, algorithm=${c.algorithm}`;
  if (qop) h += `, qop=${qop}, nc=${nc}, cnonce="${cnonce}"`;
  if (c.opaque) h += `, opaque="${c.opaque}"`;
  return h;
}

// bakit nireject ng tidb
let lastProblem = null;

// tawag sa tidb gamit keys
async function callDataService(endpoint, method, params) {
  // kunin keys, tanggal extra space
  const base = (process.env.TIDB_APP_URL || '').trim();
  const user = (process.env.TIDB_PUBLIC_KEY || '').trim();
  const pass = (process.env.TIDB_PRIVATE_KEY || '').trim();

  // url ng endpoint
  let url = `${base}/endpoint/${endpoint}`;
  // get sa url, post sa body
 if (method === 'GET' && params && Object.keys(params).length) url += `?${new URLSearchParams(params)}`;
  const options = { method, headers: { 'Content-Type': 'application/json' } };
  if (method === 'POST') options.body = JSON.stringify(params || {});

  // first knock, 401 muna
  const first = await fetch(url, options);
  if (first.status !== 401) return first;

  // second try may sagot na
  const challenge = first.headers.get('www-authenticate');
  const uri = new URL(url).pathname + new URL(url).search;
  options.headers.Authorization = digestHeader(challenge, method, uri, user, pass);
  const second = await fetch(url, options);

  // ayaw pa rin, save reason
  if (second.status === 401) {
    lastProblem = { challenge: challenge || 'none', publicKeyLength: user.length, privateKeyLength: pass.length };
  }
  return second;
}

// tatakbo every /api/tidb
module.exports = async (req, res) => {
  // check kung may keys
  if (req.method === 'GET') {
    res.status(200).json({
      ok: true,
      hasUrl: Boolean(process.env.TIDB_APP_URL),
      hasPublicKey: Boolean(process.env.TIDB_PUBLIC_KEY),
      hasPrivateKey: Boolean(process.env.TIDB_PRIVATE_KEY),
    });
    return;
  }

  // kunin endpoint at values
  const { endpoint, params } = req.body || {};
  const method = ALLOWED[endpoint];

  // block pag wala sa list
  if (!method) {
    res.status(400).json({ error: 'Unknown endpoint' });
    return;
  }

  try {
    const r = await callDataService(endpoint, method, params);
    // pakita bakit nireject
    if (r.status === 401) {
      res.status(401).json({ error: 'TiDB rejected the keys', problem: lastProblem });
      return;
    }
    // pasa sagot ng tidb sa site
    const text = await r.text();
    res.status(r.status).setHeader('Content-Type', 'application/json').send(text);
  } catch (err) {
    // may sira
    res.status(500).json({ error: err.message });
  }
};