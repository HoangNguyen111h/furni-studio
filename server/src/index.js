import { createApp } from './app.js';
import { env } from './config/env.js';
import { closePool, pingDb } from './config/db.js';
import { logger } from './shared/logger.js';
import { expireUnpaidOrders } from './jobs/expiryCleanup.js';

const app = createApp();

const server = app.listen(env.port, async () => {
  let dbStatus = 'NOT CONFIGURED';
  try {
    const res = await pingDb();
    if (res.ok) {
      dbStatus = `CONNECTED (${env.db.host}:${env.db.port}/${env.db.database})`;
    }
  } catch (err) {
    dbStatus = `CONNECTION FAILED (${err.message})`;
  }

  const vnpayReady = Boolean(env.payment.tmnCode && env.payment.hashSecret && env.payment.returnUrl);

  console.log('');
  console.log('============================================================');
  console.log('  FURNI STUDIO API SERVER');
  console.log('  - Status        : LISTENING');
  console.log(`  - Port          : ${env.port} (http://localhost:${env.port})`);
  console.log(`  - Environment   : ${env.nodeEnv}`);
  console.log(`  - Client Origin : ${env.clientOrigin}`);
  console.log(`  - TiDB Cloud    : ${dbStatus}`);
  console.log(`  - VNPay Sandbox : ${vnpayReady ? 'CONFIGURED' : 'NOT CONFIGURED'}`);
  if (vnpayReady) {
    console.log(`    + Return URL  : ${env.payment.returnUrl}`);
    console.log(`    + IPN URL     : ${env.payment.ipnUrl}`);
  }
  console.log('============================================================');
  console.log('');
});

const expiryTimer = setInterval(
  () => expireUnpaidOrders().catch((err) => logger.error('Order expiry failed', { error: err.message })),
  60_000
);
expiryTimer.unref();

async function shutdown(signal) {
  clearInterval(expiryTimer);
  logger.info('Shutting down gracefully', { signal });
  server.close(async () => {
    await closePool();
    process.exit(0);
  });
}

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));
