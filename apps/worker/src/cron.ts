import cron from 'node-cron';
import { SendJob, Mailbox, Lock } from '@outreach/db';
import { publishSendJob, type RabbitConfig } from '@outreach/queue';
import { config } from './config';
import os from 'os';

const owner = `${os.hostname()}-${process.pid}`;

async function withLock(name: string, ttlMs: number, fn: () => Promise<void>): Promise<void> {
  const expiresAt = new Date(Date.now() + ttlMs);
  try {
    await Lock.findOneAndUpdate(
      {
        name,
        $or: [{ expiresAt: { $lte: new Date() } }, { owner }],
      },
      { name, owner, expiresAt },
      { upsert: true, new: true }
    );
  } catch {
    // Another instance holds the lock
    const existing = await Lock.findOne({ name });
    if (!existing || existing.owner !== owner) {
      console.log(`[cron] skip ${name}; lock held by ${existing?.owner}`);
      return;
    }
  }

  // Verify we own it
  const lock = await Lock.findOne({ name, owner });
  if (!lock) return;

  try {
    await fn();
  } finally {
    await Lock.deleteOne({ name, owner });
  }
}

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

function todayKey(date = new Date()): string {
  return date.toISOString().slice(0, 10);
}

export function startCronJobs(): void {
  cron.schedule(config.cronDueJobs, async () => {
    await withLock('cron:due-jobs', 50_000, async () => {
      const now = new Date();
      const due = await SendJob.find({
        status: 'queued',
        dueAt: { $lte: now },
        $or: [{ publishedToQueueAt: null }, { publishedToQueueAt: { $exists: false } }],
      }).limit(100);

      let published = 0;
      for (const job of due) {
        const claimed = await SendJob.findOneAndUpdate(
          {
            _id: job._id,
            status: 'queued',
            $or: [{ publishedToQueueAt: null }, { publishedToQueueAt: { $exists: false } }],
          },
          {
            $set: {
              status: 'published',
              publishedToQueueAt: new Date(),
            },
          },
          { new: true }
        );
        if (!claimed) continue;

        await publishSendJob(rabbitCfg(), {
          sendJobId: claimed._id.toString(),
          campaignId: claimed.campaignId.toString(),
          prospectId: claimed.prospectId.toString(),
          stepNumber: claimed.stepNumber,
        });
        published += 1;
      }

      console.log(
        `[cron] due-jobs run at ${now.toISOString()} published=${published}`
      );
    });
  });

  cron.schedule(config.cronMaintenance, async () => {
    await withLock('cron:maintenance', 240_000, async () => {
      const day = todayKey();
      const quotaReset = await Mailbox.updateMany(
        { dayKey: { $ne: day } },
        { $set: { dayKey: day, sentToday: 0 } }
      );

      const stuckBefore = new Date(Date.now() - config.stuckJobMinutes * 60_000);
      const stuck = await SendJob.updateMany(
        {
          status: 'processing',
          processingStartedAt: { $lte: stuckBefore },
        },
        {
          $set: {
            status: 'queued',
            publishedToQueueAt: undefined,
            lastError: 'Requeued after stuck processing',
            dueAt: new Date(),
          },
        }
      );

      // Also requeue published jobs that never completed (worker crash before claim)
      const stalePublished = await SendJob.updateMany(
        {
          status: 'published',
          publishedToQueueAt: { $lte: stuckBefore },
        },
        {
          $set: {
            status: 'queued',
            publishedToQueueAt: undefined,
            lastError: 'Requeued stale published job',
            dueAt: new Date(),
          },
        }
      );

      console.log(
        `[cron] maintenance run day=${day} quotaReset=${quotaReset.modifiedCount} stuckRequeued=${stuck.modifiedCount} stalePublished=${stalePublished.modifiedCount}`
      );
    });
  });

  console.log(
    `[cron] scheduled due-jobs="${config.cronDueJobs}" maintenance="${config.cronMaintenance}"`
  );
}
