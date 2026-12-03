import mongoose from 'mongoose';
import { createApp } from './app';
import { config } from './config';
import { initRabbit } from './services/rabbit';
import { seedAdmin } from './scripts/seed';

async function main() {
  await mongoose.connect(config.mongodbUri);
  console.log('[api] MongoDB connected');

  await initRabbit();
  await seedAdmin();
  console.log(
    `[api] config maxSendAttempts=${config.maxSendAttempts} dailySendLimit=${config.dailySendLimit} dryRun=${config.dryRun}`
  );

  const app = createApp();
  app.listen(config.port, () => {
    console.log(`[api] listening on :${config.port}`);
  });
}

main().catch((err) => {
  console.error('[api] fatal', err);
  process.exit(1);
});
