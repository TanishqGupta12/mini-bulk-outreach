import mongoose, { Schema, Document } from 'mongoose';

export interface ILock extends Document {
  name: string;
  owner: string;
  expiresAt: Date;
}

const LockSchema = new Schema<ILock>({
  name: { type: String, required: true, unique: true },
  owner: { type: String, required: true },
  expiresAt: { type: Date, required: true },
});

LockSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

export const Lock = mongoose.model<ILock>('Lock', LockSchema);
