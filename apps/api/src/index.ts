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

  const app = createApp();
  app.listen(config.port, () => {
    console.log(`[api] listening on :${config.port}`);
  });
}

main().catch((err) => {
  console.error('[api] fatal', err);
  process.exit(1);
});
