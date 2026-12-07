import fs from 'node:fs';
import mysql from 'mysql2/promise';
import { env } from './env.js';
import { AppError } from '../shared/errors.js';

let pool = null;

function buildSslConfig() {
  if (!env.db.host || env.db.host === 'localhost' || env.db.host === '127.0.0.1') {
    return env.db.sslCaPath
      ? { ca: fs.readFileSync(env.db.sslCaPath, 'utf8'), minVersion: 'TLSv1.2', rejectUnauthorized: true }
      : undefined;
  }

  // TiDB Cloud requires TLS with certificate verification (never disable rejectUnauthorized)
  const ssl = {
    minVersion: 'TLSv1.2',
    rejectUnauthorized: true,
  };
  if (env.db.sslCaPath) {
    ssl.ca = fs.readFileSync(env.db.sslCaPath, 'utf8');
  }
  return ssl;
}

export function getPool() {
  if (pool) return pool;

  if (!env.db.host || !env.db.user) {
    throw new AppError(503, 'DB_NOT_CONFIGURED', 'Database connection is not configured');
  }

  pool = mysql.createPool({
    host: env.db.host,
    port: env.db.port,
    user: env.db.user,
    password: env.db.password,
    database: env.db.database,
    ssl: buildSslConfig(),
    waitForConnections: true,
    connectionLimit: env.db.poolLimit,
    queueLimit: 0,
    timezone: 'Z',
    supportBigNumbers: true,
    bigNumberStrings: true,
  });

  return pool;
}

export async function pingDb() {
  if (!env.db.host || !env.db.user) {
    return { configured: false, ok: false };
  }
  const db = getPool();
  await db.query('SELECT 1');
  return { configured: true, ok: true };
}

export async function closePool() {
  if (pool) {
    await pool.end();
    pool = null;
  }
}
