import { Router, raw } from 'express';
import { ok, fail } from '@outreach/shared';
import { WebhookEvent } from '@outreach/db';
import { verifyNylasWebhookSignature } from '../services/nylas';
import { enqueueWebhookEvent } from '../services/rabbit';

const router = Router();

// Challenge handshake (Nylas sends GET or POST with challenge)
router.get('/nylas', (req, res) => {
  const challenge = req.query.challenge;
  if (challenge) {
    res.status(200).send(String(challenge));
    return;
  }
  res.status(200).json(ok({ status: 'ok' }));
});

router.post('/nylas', raw({ type: '*/*' }), async (req, res) => {
  try {
    const rawBody = Buffer.isBuffer(req.body)
      ? req.body
      : Buffer.from(typeof req.body === 'string' ? req.body : JSON.stringify(req.body ?? {}));

    const signature =
      req.header('x-nylas-signature') ||
      req.header('X-Nylas-Signature') ||
      undefined;

    if (!verifyNylasWebhookSignature(rawBody, signature)) {
      res.status(401).json(fail('INVALID_SIGNATURE', 'Webhook signature mismatch'));
      return;
    }

    const payload = JSON.parse(rawBody.toString('utf8')) as {
      id?: string;
      type?: string;
      data?: unknown;
      challenge?: string;
    };

    if (payload.challenge) {
      res.status(200).send(payload.challenge);
      return;
    }

    const providerEventId = payload.id || `evt_${Date.now()}`;
    const type = payload.type || 'unknown';

    let event;
    try {
      event = await WebhookEvent.create({
        providerEventId,
        type,
        payload,
        processingStatus: 'received',
      });
    } catch (err: unknown) {
      if ((err as { code?: number }).code === 11000) {
        res.status(200).json(ok({ duplicate: true }));
        return;
      }
      throw err;
    }

    await enqueueWebhookEvent({
      webhookEventId: event._id.toString(),
      providerEventId,
    });

    res.status(200).json(ok({ accepted: true, id: event._id }));
  } catch (err) {
    console.error('[webhook]', err);
    res.status(500).json(fail('WEBHOOK_ERROR', 'Failed to process webhook'));
  }
});

export default router;
