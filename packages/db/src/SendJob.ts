import mongoose, { Schema, Document, Types } from 'mongoose';
import { SEND_JOB_STATUSES, type SendJobStatus } from '@outreach/shared';

export interface ISendJob extends Document {
  campaignId: Types.ObjectId;
  prospectId: Types.ObjectId;
  mailboxId: Types.ObjectId;
  stepNumber: number;
  dueAt: Date;
  status: SendJobStatus;
  attempts: number;
  maxAttempts: number;
  lastError?: string;
  idempotencyKey: string;
  publishedToQueueAt?: Date;
  providerMessageId?: string;
  threadId?: string;
  processingStartedAt?: Date;
  createdAt: Date;
  updatedAt: Date;
}

const SendJobSchema = new Schema<ISendJob>(
  {
    campaignId: { type: Schema.Types.ObjectId, ref: 'Campaign', required: true },
    prospectId: { type: Schema.Types.ObjectId, ref: 'Prospect', required: true },
    mailboxId: { type: Schema.Types.ObjectId, ref: 'Mailbox', required: true },
    stepNumber: { type: Number, required: true, min: 1 },
    dueAt: { type: Date, required: true },
    status: { type: String, enum: SEND_JOB_STATUSES, default: 'queued' },
    attempts: { type: Number, default: 0 },
    maxAttempts: { type: Number, default: 3 },
    lastError: { type: String },
    idempotencyKey: { type: String, required: true, unique: true },
    publishedToQueueAt: { type: Date },
    providerMessageId: { type: String },
    threadId: { type: String },
    processingStartedAt: { type: Date },
  },
  { timestamps: true }
);

SendJobSchema.index({ status: 1, dueAt: 1 });
SendJobSchema.index({ prospectId: 1, status: 1 });
SendJobSchema.index({ campaignId: 1, status: 1 });

export const SendJob = mongoose.model<ISendJob>('SendJob', SendJobSchema);
