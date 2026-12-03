import mongoose, { Schema, Document, Types } from 'mongoose';
import {
  OUTBOUND_CONVERSATION_STATUSES,
  INBOUND_CONVERSATION_STATUSES,
  CLASSIFICATIONS,
  type Classification,
} from '@outreach/shared';

export interface IEmailConversation extends Document {
  campaignId: Types.ObjectId;
  prospectId: Types.ObjectId;
  mailboxId: Types.ObjectId;
  sendJobId?: Types.ObjectId;
  webhookEventId?: Types.ObjectId;
  direction: 'outbound' | 'inbound';
  stepNumber?: number;
  subject: string;
  bodyHtml?: string;
  bodyText?: string;
  snippet?: string;
  providerMessageId?: string;
  threadId?: string;
  inReplyTo?: string;
  providerAccountId?: string;
  status: string;
  classification?: Classification;
  classificationConfidence?: number;
  classificationMethod?: 'ai' | 'rules';
  classificationError?: string;
  sentAt?: Date;
  receivedAt?: Date;
  repliedAt?: Date;
  createdAt: Date;
  updatedAt: Date;
}

const EmailConversationSchema = new Schema<IEmailConversation>(
  {
    campaignId: { type: Schema.Types.ObjectId, ref: 'Campaign', required: true },
    prospectId: { type: Schema.Types.ObjectId, ref: 'Prospect', required: true },
    mailboxId: { type: Schema.Types.ObjectId, ref: 'Mailbox', required: true },
    sendJobId: { type: Schema.Types.ObjectId, ref: 'SendJob' },
    webhookEventId: { type: Schema.Types.ObjectId, ref: 'WebhookEvent' },
    direction: { type: String, enum: ['outbound', 'inbound'], required: true },
    stepNumber: { type: Number },
    subject: { type: String, required: true },
    bodyHtml: { type: String },
    bodyText: { type: String },
    snippet: { type: String },
    providerMessageId: { type: String },
    threadId: { type: String },
    inReplyTo: { type: String },
    providerAccountId: { type: String },
    status: {
      type: String,
      required: true,
      enum: [...OUTBOUND_CONVERSATION_STATUSES, ...INBOUND_CONVERSATION_STATUSES],
    },
    classification: { type: String, enum: CLASSIFICATIONS },
    classificationConfidence: { type: Number },
    classificationMethod: { type: String, enum: ['ai', 'rules'] },
    classificationError: { type: String },
    sentAt: { type: Date },
    receivedAt: { type: Date },
    repliedAt: { type: Date },
  },
  { timestamps: true }
);

EmailConversationSchema.index(
  { providerMessageId: 1 },
  { unique: true, partialFilterExpression: { providerMessageId: { $type: 'string' } } }
);
EmailConversationSchema.index({ prospectId: 1, createdAt: 1 });
EmailConversationSchema.index({ campaignId: 1, direction: 1 });
EmailConversationSchema.index({ direction: 1, status: 1, createdAt: -1 });
EmailConversationSchema.index({ threadId: 1 });

export const EmailConversation = mongoose.model<IEmailConversation>(
  'EmailConversation',
  EmailConversationSchema
);
