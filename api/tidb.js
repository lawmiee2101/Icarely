// node tool for hashing
const crypto = require('crypto');

// The only endpoints the website can call, and their method
const ALLOWED = {
  doctors: 'GET',
  schedules: 'GET',
  appointments: 'POST',
  login: 'POST',
};

// Hashes text with MD5 or SHA-256, whichever TiDB asks for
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

// Builds the scrambled answer to TiDB's challenge
function digestHeader(challenge, method, uri, user, pass) {
  // Read TiDB's challenge (realm, nonce, qop, algorithm, opaque)
  const c = parseDigest(challenge);
  const algorithm = c.algorithm || 'MD5';
  const qop = (c.qop || '').split(',').map((q) => q.trim()).includes('auth') ? 'auth' : '';
  const nc = '00000001';
  const cnonce = crypto.randomBytes(8).toString('hex');

  // Scramble the keys and the request the way TiDB asked
  let ha1 = hash(algorithm, `${user}:${c.realm}:${pass}`);
  if (/-sess$/i.test(algorithm)) ha1 = hash(algorithm, `${ha1}:${c.nonce}:${cnonce}`);
  const ha2 = hash(algorithm, `${method}:${uri}`);
  const response = qop
    ? hash(algorithm, `${ha1}:${c.nonce}:${nc}:${cnonce}:${qop}:${ha2}`)
    : hash(algorithm, `${ha1}:${c.nonce}:${ha2}`);

  // Build the answer TiDB expects
  let h = `Digest username="${user}", realm="${c.realm}", nonce="${c.nonce}", uri="${uri}", response="${response}"`;
  if (c.algorithm) h += `, algorithm=${c.algorithm}`;
  if (qop) h += `, qop=${qop}, nc=${nc}, cnonce="${cnonce}"`;
  if (c.opaque) h += `, opaque="${c.opaque}"`;
  return h;
}

// Calls a TiDB endpoint using the secret keys from .env.local
async function callDataService(endpoint, method, params) {
  // Read the keys and app URL from the environment
  const base = process.env.TIDB_APP_URL;
  const user = process.env.TIDB_PUBLIC_KEY;
  const pass = process.env.TIDB_PRIVATE_KEY;

  // Build the full endpoint URL, e.g. .../endpoint/doctors
  let url = `${base}/endpoint/${endpoint}`;
  // GET sends values in the URL; POST sends them in the body
  if (method === 'GET' && params) url += `?${new URLSearchParams(params)}`;
  const options = { method, headers: { 'Content-Type': 'application/json' } };
  if (method === 'POST') options.body = JSON.stringify(params || {});

  // First knock: TiDB replies 401 with a one-time code
  const first = await fetch(url, options);
  if (first.status !== 401) return first;

  // Second try: answer the challenge with the scrambled keys
  const challenge = first.headers.get('www-authenticate');
  const uri = new URL(url).pathname + new URL(url).search;
  options.headers.Authorization = digestHeader(challenge, method, uri, user, pass);
  return fetch(url, options);
}

// Vercel runs this function on every request to /api/tidb
module.exports = async (req, res) => {
      if (req.method === 'GET') {
        res.status(200).json({
         ok: true,
        hasUrl: Boolean(process.env.TIDB_APP_URL),
        hasPublicKey: Boolean(process.env.TIDB_PUBLIC_KEY),
        hasPrivateKey: Boolean(process.env.TIDB_PRIVATE_KEY),
    });
    return;
  }
  
  // Read which endpoint and values the website sent
  const { endpoint, params } = req.body || {};
  // Look up the method; undefined if the endpoint is not allowed
  const method = ALLOWED[endpoint];

  // Block any endpoint that is not in the list
  if (!method) {
    res.status(400).json({ error: 'Unknown endpoint' });
    return;
  }

  try {
    // Ask TiDB and pass its answer back to the website
    const r = await callDataService(endpoint, method, params);
    const text = await r.text();
    res.status(r.status).setHeader('Content-Type', 'application/json').send(text);
  } catch (err) {
    // Something broke (e.g. missing keys or no internet)
    res.status(500).json({ error: err.message });
  }
};