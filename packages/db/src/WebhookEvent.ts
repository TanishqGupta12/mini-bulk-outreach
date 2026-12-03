import mongoose, { Schema, Document } from 'mongoose';
import { WEBHOOK_PROCESSING_STATUSES, type WebhookProcessingStatus } from '@outreach/shared';

export interface IWebhookEvent extends Document {
  providerEventId: string;
  type: string;
  payload: Record<string, unknown>;
  processingStatus: WebhookProcessingStatus;
  processedAt?: Date;
  lastError?: string;
  createdAt: Date;
  updatedAt: Date;
}

const WebhookEventSchema = new Schema<IWebhookEvent>(
  {
    providerEventId: { type: String, required: true, unique: true },
    type: { type: String, required: true },
    payload: { type: Schema.Types.Mixed, required: true },
    processingStatus: {
      type: String,
      enum: WEBHOOK_PROCESSING_STATUSES,
      default: 'received',
    },
    processedAt: { type: Date },
    lastError: { type: String },
  },
  { timestamps: true }
);

WebhookEventSchema.index({ processingStatus: 1, createdAt: 1 });

export const WebhookEvent = mongoose.model<IWebhookEvent>('WebhookEvent', WebhookEventSchema);
