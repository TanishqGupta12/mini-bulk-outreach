import amqp, { Channel, ConsumeMessage } from 'amqplib';
import { ROUTING_KEYS } from '@outreach/shared';

export type RabbitConfig = {
  url: string;
  exchange: string;
  queueSend: string;
  queueEvents: string;
  queueDlq: string;
  prefetch?: number;
};

export type SendJobMessage = {
  sendJobId: string;
  campaignId: string;
  prospectId: string;
  stepNumber: number;
};

export type WebhookJobMessage = {
  webhookEventId: string;
  providerEventId: string;
};

// amqplib typings: connect() returns ChannelModel
type AmqpConnection = Awaited<ReturnType<typeof amqp.connect>>;

let connection: AmqpConnection | null = null;
let channel: Channel | null = null;

export async function connectRabbit(cfg: RabbitConfig): Promise<Channel> {
  if (channel) return channel;

  connection = await amqp.connect(cfg.url);
  const ch = await connection.createChannel();
  await ch.prefetch(cfg.prefetch ?? 5);

  await ch.assertExchange(cfg.exchange, 'topic', { durable: true });
  await ch.assertExchange(`${cfg.exchange}.dlx`, 'topic', { durable: true });

  await ch.assertQueue(cfg.queueDlq, { durable: true });
  await ch.bindQueue(cfg.queueDlq, `${cfg.exchange}.dlx`, '#');

  const queueArgs = {
    'x-dead-letter-exchange': `${cfg.exchange}.dlx`,
  };

  await ch.assertQueue(cfg.queueSend, { durable: true, arguments: queueArgs });
  await ch.assertQueue(cfg.queueEvents, { durable: true, arguments: queueArgs });

  await ch.bindQueue(cfg.queueSend, cfg.exchange, ROUTING_KEYS.SEND);
  await ch.bindQueue(cfg.queueEvents, cfg.exchange, ROUTING_KEYS.WEBHOOK);

  connection.on('close', () => {
    connection = null;
    channel = null;
  });

  channel = ch;
  return ch;
}

export async function publishJson(
  cfg: RabbitConfig,
  routingKey: string,
  payload: unknown
): Promise<void> {
  const ch = await connectRabbit(cfg);
  const body = Buffer.from(JSON.stringify(payload));
  ch.publish(cfg.exchange, routingKey, body, {
    contentType: 'application/json',
    persistent: true,
    messageId: `${routingKey}-${Date.now()}`,
  });
}

export async function publishSendJob(cfg: RabbitConfig, msg: SendJobMessage): Promise<void> {
  await publishJson(cfg, ROUTING_KEYS.SEND, msg);
}

export async function publishWebhookEvent(
  cfg: RabbitConfig,
  msg: WebhookJobMessage
): Promise<void> {
  await publishJson(cfg, ROUTING_KEYS.WEBHOOK, msg);
}

export async function consumeQueue(
  cfg: RabbitConfig,
  queue: string,
  handler: (msg: ConsumeMessage, ch: Channel) => Promise<void>
): Promise<void> {
  const ch = await connectRabbit(cfg);
  await ch.consume(queue, async (msg) => {
    if (!msg) return;
    try {
      await handler(msg, ch);
    } catch (err) {
      console.error(`[rabbit] handler error on ${queue}:`, err);
      ch.nack(msg, false, false);
    }
  });
}

export async function closeRabbit(): Promise<void> {
  try {
    if (channel) await channel.close();
    if (connection) await connection.close();
  } finally {
    channel = null;
    connection = null;
  }
}
