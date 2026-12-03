import { Router } from 'express';
import jwt from 'jsonwebtoken';
import { ok, fail } from '@outreach/shared';
import { Mailbox } from '@outreach/db';
import { requireAuth } from '../middleware/auth';
import { config } from '../config';
import { exchangeCodeForGrant, getNylasAuthUrl } from '../services/nylas';
import { todayKey } from '../utils/dayKey';

const router = Router();

router.get('/', requireAuth, async (_req, res) => {
  const mailboxes = await Mailbox.find().sort({ createdAt: -1 });
  res.json(ok(mailboxes));
});

router.get('/nylas/connect', requireAuth, (req, res) => {
  try {
    const state = jwt.sign(
      { userId: req.user!.userId, purpose: 'nylas_oauth' },
      config.jwtSecret,
      { expiresIn: '15m' }
    );
    const url = getNylasAuthUrl(state);
    res.json(ok({ url }));
  } catch (err) {
    res.status(500).json(
      fail('NYLAS_CONFIG', err instanceof Error ? err.message : 'Nylas not configured')
    );
  }
});

router.get('/nylas/callback', async (req, res) => {
  try {
    const code = String(req.query.code ?? '');
    const state = String(req.query.state ?? '');
    if (!code || !state) {
      res.status(400).send('Missing code or state');
      return;
    }

    jwt.verify(state, config.jwtSecret);
    const { grantId, email } = await exchangeCodeForGrant(code);

    const mailbox = await Mailbox.findOneAndUpdate(
      { nylasGrantId: grantId },
      {
        email: email.toLowerCase(),
        nylasGrantId: grantId,
        status: 'connected',
        dailyLimit: config.dailySendLimit,
        dayKey: todayKey(),
        lastError: undefined,
      },
      { upsert: true, new: true, setDefaultsOnInsert: true }
    );

    // Ensure sentToday exists on insert
    if (mailbox.sentToday == null) {
      mailbox.sentToday = 0;
      await mailbox.save();
    }

    res.redirect(`${config.frontendUrl}/mailboxes?connected=1&email=${encodeURIComponent(mailbox.email)}`);
  } catch (err) {
    console.error('[nylas callback]', err);
    res.redirect(`${config.frontendUrl}/mailboxes?error=oauth_failed`);
  }
});

router.post('/:id/disconnect', requireAuth, async (req, res) => {
  const mailbox = await Mailbox.findByIdAndUpdate(
    req.params.id,
    { status: 'disconnected' },
    { new: true }
  );
  if (!mailbox) {
    res.status(404).json(fail('NOT_FOUND', 'Mailbox not found'));
    return;
  }
  res.json(ok(mailbox));
});

router.delete('/:id', requireAuth, async (req, res) => {
  const mailbox = await Mailbox.findById(req.params.id);
  if (!mailbox) {
    res.status(404).json(fail('NOT_FOUND', 'Mailbox not found'));
    return;
  }
  await mailbox.deleteOne();
  res.json(ok({ deleted: true, id: req.params.id }));
});

export default router;
