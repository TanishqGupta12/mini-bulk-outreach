import dotenv from 'dotenv';
import path from 'path';

const candidates = [
  path.resolve(process.cwd(), '.env'),
  path.resolve(process.cwd(), '../../.env'),
  path.resolve(__dirname, '../../../.env'),
];
for (const p of candidates) {
  dotenv.config({ path: p });
}
dotenv.config();

function required(name: string, fallback?: string): string {
  const value = process.env[name] ?? fallback;
  if (!value) {
    throw new Error(`Missing required env var: ${name}`);
  }
  return value;
}

export const config = {
  port: Number(process.env.PORT ?? 4000),
  mongodbUri: required('MONGODB_URI', 'mongodb://127.0.0.1:27017/outreach_task'),
  appUrl: required('APP_URL', 'http://localhost:4000'),
  frontendUrl: required('FRONTEND_URL', 'http://localhost:3000'),
  /** Comma-separated extra browser origins allowed by CORS (optional). */
  corsOrigins: (process.env.CORS_ORIGINS ?? '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean),
  jwtSecret: required('JWT_SECRET', 'dev-secret-change-me'),
  adminApiKey: process.env.ADMIN_API_KEY ?? '',
  seedAdminEmail: process.env.SEED_ADMIN_EMAIL ?? 'admin@example.com',
  seedAdminPassword: process.env.SEED_ADMIN_PASSWORD ?? 'admin123456',
  rabbitmqUrl: required('RABBITMQ_URL', 'amqp://guest:guest@127.0.0.1:5672'),
  rabbitmqExchange: process.env.RABBITMQ_EXCHANGE ?? 'outreach.execution',
  rabbitmqQueueSend: process.env.RABBITMQ_QUEUE_SEND ?? 'outreach.send',
  rabbitmqQueueEvents: process.env.RABBITMQ_QUEUE_EVENTS ?? 'outreach.events',
  rabbitmqQueueDlq: process.env.RABBITMQ_QUEUE_DLQ ?? 'outreach.dlq',
  rabbitmqPrefetch: Number(process.env.RABBITMQ_PREFETCH ?? 5),
  maxSendAttempts: Number(process.env.MAX_SEND_ATTEMPTS ?? 3),
  dailySendLimit: Number(process.env.DAILY_SEND_LIMIT ?? 20),
  dryRun: String(process.env.DRY_RUN ?? 'false') === 'true',
  nylas: {
    apiKey: process.env.NYLAS_API_KEY ?? '',
    clientId: process.env.NYLAS_CLIENT_ID ?? '',
    clientSecret: process.env.NYLAS_CLIENT_SECRET ?? '',
    apiUri: process.env.NYLAS_API_URI ?? 'https://api.us.nylas.com',
    redirectUri:
      process.env.NYLAS_REDIRECT_URI ?? 'http://localhost:4000/api/mailboxes/nylas/callback',
    webhookSecret: process.env.NYLAS_WEBHOOK_SECRET ?? '',
  },
  openaiApiKey: process.env.OPENAI_API_KEY ?? '',
  openaiModel: process.env.OPENAI_MODEL ?? 'gpt-4o-mini',
};
