export const PROSPECT_STATUSES = [
  'pending',
  'scheduled',
  'contacted',
  'replied',
  'bounced',
  'failed',
  'stopped',
  'cancelled',
] as const;

export const CAMPAIGN_STATUSES = ['draft', 'active', 'paused', 'completed'] as const;

export const MAILBOX_STATUSES = ['connected', 'disconnected', 'error'] as const;

export const SEND_JOB_STATUSES = [
  'queued',
  'published',
  'processing',
  'sent',
  'failed',
  'cancelled',
] as const;

export const OUTBOUND_CONVERSATION_STATUSES = [
  'queued',
  'sending',
  'sent',
  'failed',
  'cancelled',
] as const;

export const INBOUND_CONVERSATION_STATUSES = ['replied', 'bounced', 'failed'] as const;

export const CLASSIFICATIONS = [
  'INTERESTED',
  'NOT_INTERESTED',
  'OOO_AUTOMATED',
  'OTHER',
] as const;

export const WEBHOOK_PROCESSING_STATUSES = [
  'received',
  'processing',
  'processed',
  'ignored',
  'error',
] as const;

export const ROUTING_KEYS = {
  SEND: 'job.send',
  WEBHOOK: 'event.webhook',
} as const;

export type ProspectStatus = (typeof PROSPECT_STATUSES)[number];
export type CampaignStatus = (typeof CAMPAIGN_STATUSES)[number];
export type MailboxStatus = (typeof MAILBOX_STATUSES)[number];
export type SendJobStatus = (typeof SEND_JOB_STATUSES)[number];
export type Classification = (typeof CLASSIFICATIONS)[number];
export type WebhookProcessingStatus = (typeof WEBHOOK_PROCESSING_STATUSES)[number];
