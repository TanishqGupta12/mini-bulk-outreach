import { Router } from 'express';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { z } from 'zod';
import { ok, fail } from '@outreach/shared';
import { User } from '@outreach/db';
import { config } from '../config';
import { requireAuth } from '../middleware/auth';

const router = Router();

const credentialsSchema = z.object({
  email: z.string().email(),
  password: z.string().min(6),
  name: z.string().min(1).optional(),
});

router.post('/register', async (req, res) => {
  const parsed = credentialsSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json(fail('VALIDATION_ERROR', 'Invalid input', parsed.error.flatten()));
    return;
  }

  const existing = await User.findOne({ email: parsed.data.email.toLowerCase() });
  if (existing) {
    res.status(409).json(fail('CONFLICT', 'Email already registered'));
    return;
  }

  const passwordHash = await bcrypt.hash(parsed.data.password, 10);
  const user = await User.create({
    email: parsed.data.email.toLowerCase(),
    passwordHash,
    name: parsed.data.name ?? parsed.data.email.split('@')[0],
  });

  const token = jwt.sign(
    { userId: user._id.toString(), email: user.email },
    config.jwtSecret,
    { expiresIn: '7d' }
  );

  res.status(201).json(
    ok({
      token,
      user: { id: user._id, email: user.email, name: user.name },
    })
  );
});

router.post('/login', async (req, res) => {
  const parsed = credentialsSchema.omit({ name: true }).safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json(fail('VALIDATION_ERROR', 'Invalid input', parsed.error.flatten()));
    return;
  }

  const user = await User.findOne({ email: parsed.data.email.toLowerCase() });
  if (!user || !(await bcrypt.compare(parsed.data.password, user.passwordHash))) {
    res.status(401).json(fail('UNAUTHORIZED', 'Invalid email or password'));
    return;
  }

  const token = jwt.sign(
    { userId: user._id.toString(), email: user.email },
    config.jwtSecret,
    { expiresIn: '7d' }
  );

  res.json(ok({ token, user: { id: user._id, email: user.email, name: user.name } }));
});

router.get('/me', requireAuth, async (req, res) => {
  if (req.user?.userId === 'admin-key') {
    res.json(ok({ id: 'admin-key', email: req.user.email, name: 'Admin API Key' }));
    return;
  }
  const user = await User.findById(req.user!.userId).select('-passwordHash');
  if (!user) {
    res.status(404).json(fail('NOT_FOUND', 'User not found'));
    return;
  }
  res.json(ok({ id: user._id, email: user.email, name: user.name }));
});

export default router;
