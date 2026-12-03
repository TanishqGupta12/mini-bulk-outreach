import mongoose from 'mongoose';
import bcrypt from 'bcryptjs';
import { User } from '@outreach/db';
import { config } from '../config';

export async function seedAdmin(): Promise<void> {
  const email = config.seedAdminEmail.toLowerCase();
  const existing = await User.findOne({ email });
  if (existing) {
    console.log(`[seed] admin exists: ${email}`);
    return;
  }
  const passwordHash = await bcrypt.hash(config.seedAdminPassword, 10);
  await User.create({
    email,
    passwordHash,
    name: 'Admin',
  });
  console.log(`[seed] created admin ${email}`);
}

if (require.main === module) {
  mongoose
    .connect(config.mongodbUri)
    .then(async () => {
      await seedAdmin();
      await mongoose.disconnect();
    })
    .catch((err) => {
      console.error(err);
      process.exit(1);
    });
}
