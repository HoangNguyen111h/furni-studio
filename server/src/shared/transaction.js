import { getPool } from '../config/db.js';

/**
 * Execute a callback inside a single database transaction.
 * Repositories must use the passed connection and never commit/rollback themselves.
 */
export async function withTransaction(work) {
  const pool = getPool();
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    const result = await work(conn);
    await conn.commit();
    return result;
  } catch (err) {
    try {
      await conn.rollback();
    } catch {
      // Ignore rollback errors when connection is already lost
    }
    throw err;
  } finally {
    conn.release();
  }
}
