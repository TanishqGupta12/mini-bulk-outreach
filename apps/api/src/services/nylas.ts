import Nylas from 'nylas';
import { config } from '../config';

let client: Nylas | null = null;

export function getNylas(): Nylas {
  if (!client) {
    if (!config.nylas.apiKey) {
      throw new Error('NYLAS_API_KEY is not configured');
    }
    client = new Nylas({
      apiKey: config.nylas.apiKey,
      apiUri: config.nylas.apiUri,
    });
  }
  return client;
}

export function getNylasAuthUrl(state: string): string {
  if (!config.nylas.clientId) {
    throw new Error('NYLAS_CLIENT_ID is not configured');
  }
  const params = new URLSearchParams({
    client_id: config.nylas.clientId,
    redirect_uri: config.nylas.redirectUri,
    response_type: 'code',
    access_type: 'offline',
    state,
  });
  return `${config.nylas.apiUri}/v3/connect/auth?${params.toString()}`;
}

export async function exchangeCodeForGrant(code: string): Promise<{
  grantId: string;
  email: string;
}> {
  const nylas = getNylas();
  const response = await nylas.auth.exchangeCodeForToken({
    clientId: config.nylas.clientId,
    clientSecret: config.nylas.clientSecret,
    redirectUri: config.nylas.redirectUri,
    code,
  });

  const grantId = response.grantId;
  const email = (response as { email?: string }).email ?? '';

  if (!email && grantId) {
    const grant = await nylas.grants.find({ grantId });
    return {
      grantId,
      email: (grant.data as { email?: string }).email ?? grant.data.id,
    };
  }

  return { grantId, email };
}

export async function sendEmail(params: {
  grantId: string;
  toEmail: string;
  toName?: string;
  subject: string;
  body: string;
  replyToMessageId?: string;
}): Promise<{ id: string; threadId: string }> {
  const nylas = getNylas();
  const result = await nylas.messages.send({
    identifier: params.grantId,
    requestBody: {
      to: [{ name: params.toName, email: params.toEmail }],
      subject: params.subject,
      body: params.body.replace(/\n/g, '<br/>'),
      replyToMessageId: params.replyToMessageId,
    },
  });

  const data = result.data as { id: string; threadId?: string; thread_id?: string };
  return {
    id: data.id,
    threadId: data.threadId ?? data.thread_id ?? '',
  };
}

export function verifyNylasWebhookSignature(
  rawBody: Buffer,
  signatureHeader: string | undefined
): boolean {
  if (!config.nylas.webhookSecret) {
    console.warn('[nylas] NYLAS_WEBHOOK_SECRET not set — skipping signature verification');
    return true;
  }
  if (!signatureHeader) return false;

  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const crypto = require('crypto') as typeof import('crypto');
  const digest = crypto
    .createHmac('sha256', config.nylas.webhookSecret)
    .update(rawBody)
    .digest('hex');
  const a = Buffer.from(digest);
  const b = Buffer.from(signatureHeader);
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}
