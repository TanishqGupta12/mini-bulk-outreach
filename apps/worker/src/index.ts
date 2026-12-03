import mongoose from 'mongoose';
import { connectRabbit, consumeQueue, type RabbitConfig } from '@outreach/queue';
import { config } from './config';
import { handleSendMessage } from './sendConsumer';
import { handleWebhookMessage } from './eventConsumer';
import { startCronJobs } from './cron';

function rabbitCfg(): RabbitConfig {
  return {
    url: config.rabbitmqUrl,
    exchange: config.rabbitmqExchange,
    queueSend: config.rabbitmqQueueSend,
    queueEvents: config.rabbitmqQueueEvents,
    queueDlq: config.rabbitmqQueueDlq,
    prefetch: config.rabbitmqPrefetch,
  };
}

async function main() {
  await mongoose.connect(config.mongodbUri);
  console.log('[worker] MongoDB connected');

  const cfg = rabbitCfg();
  await connectRabbit(cfg);
  console.log('[worker] RabbitMQ connected');

  await consumeQueue(cfg, cfg.queueSend, handleSendMessage);
  await consumeQueue(cfg, cfg.queueEvents, handleWebhookMessage);
  console.log(`[worker] consuming ${cfg.queueSend} and ${cfg.queueEvents}`);

  startCronJobs();
  console.log(`[worker] DRY_RUN=${config.dryRun}`);
}

main().catch((err) => {
  console.error('[worker] fatal', err);
  process.exit(1);
});
