import mongoose, { Schema, Document } from 'mongoose';
import { MAILBOX_STATUSES, type MailboxStatus } from '@outreach/shared';

export interface IMailbox extends Document {
  email: string;
  nylasGrantId: string;
  status: MailboxStatus;
  dailyLimit: number;
  sentToday: number;
  dayKey: string;
  lastError?: string;
  createdAt: Date;
  updatedAt: Date;
}

const MailboxSchema = new Schema<IMailbox>(
  {
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    nylasGrantId: { type: String, required: true, unique: true },
    status: { type: String, enum: MAILBOX_STATUSES, default: 'connected' },
    dailyLimit: { type: Number, default: 20 },
    sentToday: { type: Number, default: 0 },
    dayKey: { type: String, required: true },
    lastError: { type: String },
  },
  { timestamps: true }
);

MailboxSchema.index({ status: 1 });

export const Mailbox = mongoose.model<IMailbox>('Mailbox', MailboxSchema);
