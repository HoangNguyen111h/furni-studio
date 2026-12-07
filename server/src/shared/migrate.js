import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { getPool, closePool } from '../config/db.js';
import { logger } from './logger.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const migrationsDir = path.resolve(__dirname, '../../migrations');

async function wasColumnAlreadyAdded(conn, statement) {
  const match = /^ALTER TABLE\s+`?(\w+)`?\s+ADD COLUMN\s+`?(\w+)`?/i.exec(statement);
  if (!match) return false;
  const [rows] = await conn.query(
    'SELECT 1 FROM information_schema.columns WHERE table_schema = DATABASE() AND table_name = ? AND column_name = ? LIMIT 1',
    [match[1], match[2]]
  );
  return rows.length > 0;
}

async function wasIndexAlreadyAdded(conn, statement) {
  const match = /^ALTER TABLE\s+`?(\w+)`?\s+ADD UNIQUE KEY\s+`?(\w+)`?/i.exec(statement);
  if (!match) return false;
  const [rows] = await conn.query(
    'SELECT 1 FROM information_schema.statistics WHERE table_schema = DATABASE() AND table_name = ? AND index_name = ? LIMIT 1',
    [match[1], match[2]]
  );
  return rows.length > 0;
}

async function diagnoseDuplicatePhones(conn) {
  const [rows] = await conn.query(`SELECT MIN(id) AS oldest_id, COUNT(*) AS accounts,
    GROUP_CONCAT(id ORDER BY id) AS user_ids
    FROM users WHERE phone IS NOT NULL GROUP BY phone HAVING COUNT(*) > 1
    ORDER BY accounts DESC LIMIT 10`);
  if (rows.length) {
    logger.error('Phone index blocked by existing duplicate accounts', {
      groups: rows.map((row) => ({ oldestId: String(row.oldest_id), accounts: Number(row.accounts), userIds: row.user_ids })),
    });
  }
  return rows.length;
}

async function runMigrations() {
  const pool = getPool();

  await pool.query(`
    CREATE TABLE IF NOT EXISTS schema_migrations (
      filename VARCHAR(255) PRIMARY KEY,
      applied_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3)
    )
  `);

  const files = (await fs.readdir(migrationsDir))
    .filter((f) => f.endsWith('.sql'))
    .sort();

  const [appliedRows] = await pool.query('SELECT filename FROM schema_migrations');
  const applied = new Set(appliedRows.map((r) => r.filename));

  for (const file of files) {
    if (applied.has(file)) {
      logger.info('Skipping already applied migration', { file });
      continue;
    }

    const sql = await fs.readFile(path.join(migrationsDir, file), 'utf8');
    const cleanedSql = sql
      .split(/\r?\n/)
      .filter((line) => !line.trim().startsWith('--'))
      .join('\n');

    const statements = cleanedSql
      .split(/;\s*(?:\r?\n|$)/)
      .map((s) => s.trim())
      .filter((s) => s.length > 0);

    const conn = await pool.getConnection();
    try {
      for (const stmt of statements) {
        // ALTER TABLE commits implicitly in MySQL/TiDB. Resume a partially applied
        // manual-refund migration without failing on columns added before a crash.
        if (['010_manual_refunds.sql', '011_return_review_images.sql', '012_return_refund_workflow.sql', '017_return_pickup_tracking.sql'].includes(file) && await wasColumnAlreadyAdded(conn, stmt)) continue;
        if (file === '009_unique_user_phone.sql' && await wasIndexAlreadyAdded(conn, stmt)) continue;
        if (file === '009_unique_user_phone.sql' && /ADD UNIQUE KEY\s+uq_users_phone/i.test(stmt)) {
          const groups = await diagnoseDuplicatePhones(conn);
          if (groups) throw new Error(`Cannot create unique phone index: ${groups} duplicate phone group(s). Review the user IDs logged above.`);
        }
        const [result] = await conn.query(stmt);
        if (file === '009_unique_user_phone.sql' && /^UPDATE users SET phone = NULL/i.test(stmt)) {
          logger.info('Cleared legacy placeholder phone values', { updatedUsers: result.affectedRows });
        }
        if (file === '009_unique_user_phone.sql' && /^UPDATE users u\s+JOIN user_phone_conflicts/i.test(stmt)) {
          logger.info('Archived and cleared duplicate account phone assignments', { updatedUsers: result.affectedRows });
        }
      }
      await conn.query('INSERT INTO schema_migrations (filename) VALUES (?)', [file]);
      logger.info('Applied migration', { file, statements: statements.length });
    } finally {
      conn.release();
    }
  }
}

runMigrations()
  .then(async () => {
    logger.info('All migrations completed');
    await closePool();
    process.exit(0);
  })
  .catch(async (err) => {
    logger.error('Migration failed', { error: err.message });
    await closePool();
    process.exit(1);
  });
