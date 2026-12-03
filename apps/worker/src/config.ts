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

export const config = {
  mongodbUri: process.env.MONGODB_URI ?? 'mongodb://127.0.0.1:27017/outreach_task',
  rabbitmqUrl: process.env.RABBITMQ_URL ?? 'amqp://guest:guest@127.0.0.1:5672',
  rabbitmqExchange: process.env.RABBITMQ_EXCHANGE ?? 'outreach.execution',
  rabbitmqQueueSend: process.env.RABBITMQ_QUEUE_SEND ?? 'outreach.send',
  rabbitmqQueueEvents: process.env.RABBITMQ_QUEUE_EVENTS ?? 'outreach.events',
  rabbitmqQueueDlq: process.env.RABBITMQ_QUEUE_DLQ ?? 'outreach.dlq',
  rabbitmqPrefetch: Number(process.env.RABBITMQ_PREFETCH ?? 5),
  maxSendAttempts: Number(process.env.MAX_SEND_ATTEMPTS ?? 3),
  dailySendLimit: Number(process.env.DAILY_SEND_LIMIT ?? 20),
  dryRun: String(process.env.DRY_RUN ?? 'false') === 'true',
  cronDueJobs: process.env.CRON_DUE_JOBS ?? '*/1 * * * *',
  cronMaintenance: process.env.CRON_MAINTENANCE ?? '*/5 * * * *',
  stuckJobMinutes: Number(process.env.STUCK_JOB_MINUTES ?? 10),
  nylas: {
    apiKey: process.env.NYLAS_API_KEY ?? '',
    apiUri: process.env.NYLAS_API_URI ?? 'https://api.us.nylas.com',
  },
  openaiApiKey: process.env.OPENAI_API_KEY ?? '',
  openaiModel: process.env.OPENAI_MODEL ?? 'gpt-4o-mini',
};
