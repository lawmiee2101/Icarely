// node tool for hashing
const crypto = require('crypto');

// The only endpoints the website can call, and their method
const ALLOWED = {
  doctors: 'GET',
  schedules: 'GET',
  appointments: 'POST',
  login: 'POST',
};

// Turns text into an MD5 code (used to scramble the keys)
const md5 = (text) => crypto.createHash('md5').update(text).digest('hex');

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
  const c = parseDigest(challenge);
  const nc = '00000001';
  const cnonce = crypto.randomBytes(8).toString('hex');
  const ha1 = md5(`${user}:${c.realm}:${pass}`);
  const ha2 = md5(`${method}:${uri}`);
  const response = md5(`${ha1}:${c.nonce}:${nc}:${cnonce}:auth:${ha2}`);
  let h = `Digest username="${user}", realm="${c.realm}", nonce="${c.nonce}", uri="${uri}", response="${response}", qop=auth, nc=${nc}, cnonce="${cnonce}"`;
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