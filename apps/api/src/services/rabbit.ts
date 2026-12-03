import {
  connectRabbit,
  publishSendJob,
  publishWebhookEvent,
  type RabbitConfig,
  type SendJobMessage,
  type WebhookJobMessage,
} from '@outreach/queue';
import { config } from '../config';

export function rabbitConfig(): RabbitConfig {
  return {
    url: config.rabbitmqUrl,
    exchange: config.rabbitmqExchange,
    queueSend: config.rabbitmqQueueSend,
    queueEvents: config.rabbitmqQueueEvents,
    queueDlq: config.rabbitmqQueueDlq,
    prefetch: config.rabbitmqPrefetch,
  };
}

export async function initRabbit(): Promise<void> {
  await connectRabbit(rabbitConfig());
  console.log('[api] RabbitMQ connected');
}

export async function enqueueSendJob(msg: SendJobMessage): Promise<void> {
  await publishSendJob(rabbitConfig(), msg);
}

export async function enqueueWebhookEvent(msg: WebhookJobMessage): Promise<void> {
  await publishWebhookEvent(rabbitConfig(), msg);
}
