import Nylas from 'nylas';
import { config } from './config';

let client: Nylas | null = null;

function getNylas(): Nylas {
  if (!client) {
    if (!config.nylas.apiKey) throw new Error('NYLAS_API_KEY is not configured');
    client = new Nylas({ apiKey: config.nylas.apiKey, apiUri: config.nylas.apiUri });
  }
  return client;
}

export async function sendViaNylas(params: {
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
  return { id: data.id, threadId: data.threadId ?? data.thread_id ?? '' };
}
