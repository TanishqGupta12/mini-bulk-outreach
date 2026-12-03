import { Channel, ConsumeMessage } from 'amqplib';
import {
  WebhookEvent,
  Prospect,
  Campaign,
  Mailbox,
  SendJob,
  EmailConversation,
} from '@outreach/db';
import { classifyReplyRules, type Classification } from '@outreach/shared';
import type { WebhookJobMessage } from '@outreach/queue';
import { config } from './config';

type NylasMessageObject = {
  id?: string;
  thread_id?: string;
  threadId?: string;
  subject?: string;
  body?: string;
  snippet?: string;
  from?: Array<{ name?: string; email?: string }>;
  to?: Array<{ name?: string; email?: string }>;
  date?: number;
  grant_id?: string;
  grantId?: string;
};

async function classifyText(text: string): Promise<{
  classification: Classification;
  confidence: number;
  method: 'ai' | 'rules';
  error?: string;
}> {
  if (config.openaiApiKey) {
    try {
      const res = await fetch('https://api.openai.com/v1/chat/completions', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${config.openaiApiKey}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          model: config.openaiModel,
          temperature: 0,
          messages: [
            {
              role: 'system',
              content:
                'Classify the email reply as exactly one of: INTERESTED, NOT_INTERESTED, OOO_AUTOMATED, OTHER. Reply with only the label.',
            },
            { role: 'user', content: text },
          ],
        }),
      });
      if (res.ok) {
        const data = (await res.json()) as {
          choices?: Array<{ message?: { content?: string } }>;
        };
        const label = (data.choices?.[0]?.message?.content || '').trim().toUpperCase();
        if (
          ['INTERESTED', 'NOT_INTERESTED', 'OOO_AUTOMATED', 'OTHER'].includes(label)
        ) {
          return {
            classification: label as Classification,
            confidence: 0.8,
            method: 'ai',
          };
        }
      }
    } catch (err) {
      const rules = classifyReplyRules(text);
      return {
        ...rules,
        error: err instanceof Error ? err.message : 'AI classification failed',
      };
    }
  }
  return classifyReplyRules(text);
}

function stripHtml(html: string): string {
  return html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
}

export async function handleWebhookMessage(msg: ConsumeMessage, ch: Channel): Promise<void> {
  const payload = JSON.parse(msg.content.toString('utf8')) as WebhookJobMessage;
  const event = await WebhookEvent.findById(payload.webhookEventId);

  if (!event) {
    ch.ack(msg);
    return;
  }

  if (event.processingStatus === 'processed' || event.processingStatus === 'ignored') {
    ch.ack(msg);
    return;
  }

  event.processingStatus = 'processing';
  await event.save();

  try {
    const body = event.payload as {
      type?: string;
      data?: { object?: NylasMessageObject };
    };

    if (event.type !== 'message.created' && body.type !== 'message.created') {
      event.processingStatus = 'ignored';
      event.processedAt = new Date();
      await event.save();
      ch.ack(msg);
      return;
    }

    const obj = body.data?.object ?? {};
    const fromEmail = (obj.from?.[0]?.email || '').toLowerCase();
    const toEmail = (obj.to?.[0]?.email || '').toLowerCase();
    const threadId = obj.thread_id || obj.threadId || '';
    const providerMessageId = obj.id || '';
    const subject = obj.subject || '(no subject)';
    const rawBody = obj.body || obj.snippet || '';
    const text = stripHtml(rawBody);

    if (!providerMessageId) {
      event.processingStatus = 'ignored';
      event.processedAt = new Date();
      event.lastError = 'No message id';
      await event.save();
      ch.ack(msg);
      return;
    }

    // Skip if we already have this message (outbound echo or duplicate)
    const existingConv = await EmailConversation.findOne({ providerMessageId });
    if (existingConv) {
      event.processingStatus = 'processed';
      event.processedAt = new Date();
      await event.save();
      ch.ack(msg);
      return;
    }

    // Skip our own outbound echoes: from matches connected mailbox
    const fromMailbox = await Mailbox.findOne({ email: fromEmail, status: 'connected' });
    if (fromMailbox) {
      event.processingStatus = 'ignored';
      event.processedAt = new Date();
      event.lastError = 'Outbound echo ignored';
      await event.save();
      ch.ack(msg);
      return;
    }

    let prospect =
      (threadId
        ? await Prospect.findOne({ lastProviderThreadId: threadId })
        : null) ||
      (await Prospect.findOne({
        email: fromEmail,
        status: { $in: ['scheduled', 'contacted', 'pending'] },
      }));

    if (!prospect && toEmail) {
      const mailbox = await Mailbox.findOne({ email: toEmail });
      if (mailbox) {
        prospect = await Prospect.findOne({
          email: fromEmail,
          mailboxId: mailbox._id,
          status: { $in: ['scheduled', 'contacted', 'pending'] },
        });
      }
    }

    if (!prospect) {
      event.processingStatus = 'ignored';
      event.processedAt = new Date();
      event.lastError = 'No matching prospect';
      await event.save();
      ch.ack(msg);
      return;
    }

    const campaign = await Campaign.findById(prospect.campaignId);
    const mailbox =
      (await Mailbox.findById(prospect.mailboxId)) ||
      (campaign ? await Mailbox.findById(campaign.mailboxId) : null);

    if (!campaign || !mailbox) {
      event.processingStatus = 'error';
      event.lastError = 'Missing campaign or mailbox for prospect';
      await event.save();
      ch.ack(msg);
      return;
    }

    let classificationResult;
    try {
      classificationResult = await classifyText(text);
    } catch (err) {
      classificationResult = {
        ...classifyReplyRules(text),
        error: err instanceof Error ? err.message : 'classification failed',
      };
    }

    const conversation = await EmailConversation.create({
      campaignId: campaign._id,
      prospectId: prospect._id,
      mailboxId: mailbox._id,
      webhookEventId: event._id,
      direction: 'inbound',
      subject,
      bodyText: text,
      bodyHtml: rawBody,
      snippet: (obj.snippet || text).slice(0, 200),
      providerMessageId,
      threadId: threadId || prospect.lastProviderThreadId,
      providerAccountId: mailbox.nylasGrantId,
      status: 'replied',
      classification: classificationResult.classification,
      classificationConfidence: classificationResult.confidence,
      classificationMethod: classificationResult.method,
      classificationError: classificationResult.error,
      receivedAt: obj.date ? new Date(obj.date * 1000) : new Date(),
      repliedAt: new Date(),
    });

    // Stop sequence regardless of classification success
    prospect.status = 'replied';
    prospect.repliedAt = new Date();
    prospect.lastInboundAt = new Date();
    prospect.classification = classificationResult.classification;
    prospect.lastEmailConversationId = conversation._id;
    if (threadId) prospect.lastProviderThreadId = threadId;
    prospect.stoppedReason = 'prospect_replied';
    await prospect.save();

    await SendJob.updateMany(
      {
        prospectId: prospect._id,
        status: { $in: ['queued', 'published', 'processing'] },
      },
      {
        $set: {
          status: 'cancelled',
          lastError: 'Cancelled due to prospect reply',
        },
      }
    );

    event.processingStatus = 'processed';
    event.processedAt = new Date();
    await event.save();

    console.log(
      `[events] reply from ${fromEmail} → prospect ${prospect._id} classified ${classificationResult.classification}; jobs cancelled`
    );
    ch.ack(msg);
  } catch (err) {
    console.error('[events] webhook processing failed', err);
    event.processingStatus = 'error';
    event.lastError = err instanceof Error ? err.message : String(err);
    await event.save();
    ch.nack(msg, false, false);
  }
}
