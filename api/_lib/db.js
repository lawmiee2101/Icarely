const mysql = require('mysql2/promise');

let pool = null;

function getPool() {
  if (pool) return pool;

  const host = (process.env.TIDB_HOST || '').trim();
  const port = Number(process.env.TIDB_PORT || 4000);
  const user = (process.env.TIDB_USER || '').trim();
  const password = (process.env.TIDB_PASSWORD || '').trim();
  const database = (process.env.TIDB_DATABASE || 'icarely').trim();

  if (!host || !user || !password) {
    throw new Error('Database connection is not configured (missing TIDB_HOST, TIDB_USER, or TIDB_PASSWORD).');
  }

  pool = mysql.createPool({
    host,
    port,
    user,
    password,
    database,
    waitForConnections: true,
    connectionLimit: 5,
    queueLimit: 0,
    enableKeepAlive: true,
    ssl: {
      minVersion: 'TLSv1.2',
      rejectUnauthorized: true,
    },
  });

  return pool;
}

/**
 * Executes a callback inside an ACID database transaction.
 * Automatically commits on success and rolls back on any thrown error.
 */
async function withTransaction(callback) {
  const conn = await getPool().getConnection();
  try {
    // basahin lagi yung latest na data para walang doble na queue number
    await conn.query('SET TRANSACTION ISOLATION LEVEL READ COMMITTED');
    await conn.beginTransaction();
    const result = await callback(conn);
    await conn.commit();
    return result;
  } catch (err) {
    try {
      await conn.rollback();
    } catch (_) {
      // Ignore secondary rollback errors
    }
    throw err;
  } finally {
    conn.release();
  }
}

module.exports = {
  getPool,
  withTransaction,
};
