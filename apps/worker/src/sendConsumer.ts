import { Channel, ConsumeMessage } from 'amqplib';
import {
  Campaign,
  Prospect,
  Mailbox,
  SendJob,
  EmailConversation,
} from '@outreach/db';
import { renderTemplate } from '@outreach/shared';
import type { SendJobMessage } from '@outreach/queue';
import { config } from './config';
import { sendViaNylas } from './nylasSend';

function todayKey(date = new Date()): string {
  return date.toISOString().slice(0, 10);
}

export async function handleSendMessage(msg: ConsumeMessage, ch: Channel): Promise<void> {
  const payload = JSON.parse(msg.content.toString('utf8')) as SendJobMessage;
  const { sendJobId } = payload;

  const claimed = await SendJob.findOneAndUpdate(
    {
      _id: sendJobId,
      status: { $in: ['queued', 'published'] },
    },
    {
      $set: { status: 'processing', processingStartedAt: new Date() },
      $inc: { attempts: 1 },
    },
    { new: true }
  );

  if (!claimed) {
    // Already processing/sent/cancelled — check idempotent outbound exists
    const existing = await SendJob.findById(sendJobId);
    if (existing?.status === 'sent' || existing?.status === 'cancelled') {
      ch.ack(msg);
      return;
    }
    console.warn(`[send] could not claim job ${sendJobId}; acking`);
    ch.ack(msg);
    return;
  }

  try {
    // Idempotency: if outbound conversation already exists for this job, mark sent and skip
    const prior = await EmailConversation.findOne({
      sendJobId: claimed._id,
      direction: 'outbound',
      status: 'sent',
    });
    if (prior) {
      claimed.status = 'sent';
      claimed.providerMessageId = prior.providerMessageId;
      claimed.threadId = prior.threadId;
      await claimed.save();
      ch.ack(msg);
      return;
    }

    const [campaign, prospect, mailbox] = await Promise.all([
      Campaign.findById(claimed.campaignId),
      Prospect.findById(claimed.prospectId),
      Mailbox.findById(claimed.mailboxId),
    ]);

    if (!campaign || !prospect || !mailbox) {
      claimed.status = 'failed';
      claimed.lastError = 'Missing campaign/prospect/mailbox';
      await claimed.save();
      ch.ack(msg);
      return;
    }

    if (campaign.status === 'paused' || campaign.status === 'completed') {
      claimed.status = 'cancelled';
      claimed.lastError = `Campaign is ${campaign.status}`;
      await claimed.save();
      ch.ack(msg);
      return;
    }

    if (['replied', 'stopped', 'cancelled', 'bounced'].includes(prospect.status)) {
      claimed.status = 'cancelled';
      claimed.lastError = `Prospect is ${prospect.status}`;
      await claimed.save();
      ch.ack(msg);
      return;
    }

    if (mailbox.status !== 'connected') {
      claimed.status = 'queued';
      claimed.dueAt = new Date(Date.now() + 15 * 60_000);
      claimed.publishedToQueueAt = undefined;
      claimed.lastError = 'Mailbox not connected';
      await claimed.save();
      ch.ack(msg);
      return;
    }

    // Quota check
    const day = todayKey();
    if (mailbox.dayKey !== day) {
      mailbox.dayKey = day;
      mailbox.sentToday = 0;
      await mailbox.save();
    }
    const limit = mailbox.dailyLimit || config.dailySendLimit;
    if (mailbox.sentToday >= limit) {
      const tomorrow = new Date();
      tomorrow.setUTCHours(24, 0, 5, 0);
      claimed.status = 'queued';
      claimed.dueAt = tomorrow;
      claimed.publishedToQueueAt = undefined;
      claimed.lastError = 'Daily quota exceeded; deferred';
      await claimed.save();
      console.log(`[send] deferred job ${sendJobId} due to quota`);
      ch.ack(msg);
      return;
    }

    const step = campaign.steps.find((s) => s.stepNumber === claimed.stepNumber);
    if (!step) {
      claimed.status = 'failed';
      claimed.lastError = `Step ${claimed.stepNumber} not found`;
      await claimed.save();
      ch.ack(msg);
      return;
    }

    const vars = {
      firstName: prospect.firstName,
      lastName: prospect.lastName,
      email: prospect.email,
      company: prospect.company,
      title: prospect.title,
    };
    const subject = renderTemplate(step.subject, vars);
    const body = renderTemplate(step.body, vars);

    let providerMessageId = '';
    let threadId = '';

    if (config.dryRun) {
      providerMessageId = `dryrun_msg_${claimed._id.toString()}`;
      threadId = prospect.lastProviderThreadId || `dryrun_thread_${prospect._id.toString()}`;
      console.log(`[send][DRY_RUN] to=${prospect.email} subject=${subject}`);
    } else {
      const sent = await sendViaNylas({
        grantId: mailbox.nylasGrantId,
        toEmail: prospect.email,
        toName: `${prospect.firstName} ${prospect.lastName}`,
        subject,
        body,
      });
      providerMessageId = sent.id;
      threadId = sent.threadId;
    }

    const conversation = await EmailConversation.create({
      campaignId: campaign._id,
      prospectId: prospect._id,
      mailboxId: mailbox._id,
      sendJobId: claimed._id,
      direction: 'outbound',
      stepNumber: claimed.stepNumber,
      subject,
      bodyText: body,
      bodyHtml: body.replace(/\n/g, '<br/>'),
      snippet: body.slice(0, 160),
      providerMessageId,
      threadId,
      providerAccountId: mailbox.nylasGrantId,
      status: 'sent',
      sentAt: new Date(),
    });

    claimed.status = 'sent';
    claimed.providerMessageId = providerMessageId;
    claimed.threadId = threadId;
    claimed.lastError = undefined;
    await claimed.save();

    mailbox.sentToday += 1;
    await mailbox.save();

    const hasNext = campaign.steps.some((s) => s.stepNumber === claimed.stepNumber + 1);
    prospect.currentStep = claimed.stepNumber;
    prospect.lastOutboundAt = new Date();
    prospect.lastEmailConversationId = conversation._id;
    prospect.lastProviderThreadId = threadId;
    prospect.status = hasNext ? 'scheduled' : 'contacted';
    await prospect.save();

    if (hasNext && !['replied', 'stopped', 'cancelled'].includes(prospect.status)) {
      // Re-check prospect after reload
      const fresh = await Prospect.findById(prospect._id);
      if (fresh && !['replied', 'stopped', 'cancelled', 'bounced'].includes(fresh.status)) {
        const nextStep = campaign.steps.find((s) => s.stepNumber === claimed.stepNumber + 1)!;
        const idempotencyKey = `${prospect._id.toString()}:${nextStep.stepNumber}`;
        const dueAt = new Date(Date.now() + nextStep.delayMinutes * 60_000);
        await SendJob.findOneAndUpdate(
          { idempotencyKey },
          {
            $setOnInsert: {
              campaignId: campaign._id,
              prospectId: prospect._id,
              mailboxId: mailbox._id,
              stepNumber: nextStep.stepNumber,
              dueAt,
              status: 'queued',
              attempts: 0,
              maxAttempts:
                Number.isFinite(config.maxSendAttempts) && config.maxSendAttempts > 0
                  ? config.maxSendAttempts
                  : 3,
              idempotencyKey,
            },
          },
          { upsert: true, new: true }
        );
      }
    }

    ch.ack(msg);
  } catch (err) {
    console.error(`[send] job ${sendJobId} failed`, err);
    const job = await SendJob.findById(sendJobId);
    if (job) {
      job.lastError = err instanceof Error ? err.message : String(err);
      if (job.attempts >= job.maxAttempts) {
        job.status = 'failed';
        await Prospect.findByIdAndUpdate(job.prospectId, {
          status: 'failed',
          stoppedReason: job.lastError,
        });
      } else {
        job.status = 'queued';
        job.dueAt = new Date(Date.now() + Math.min(15, 2 ** job.attempts) * 60_000);
        job.publishedToQueueAt = undefined;
      }
      await job.save();
    }
    ch.ack(msg);
  }
}
