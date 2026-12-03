import mongoose from 'mongoose';
import { Mailbox, Prospect, SendJob, EmailConversation } from '@outreach/db';

const API = 'http://localhost:4000';

async function api(path: string, opts: RequestInit = {}, token?: string) {
  const headers = new Headers(opts.headers || {});
  if (!(opts.body instanceof FormData)) headers.set('Content-Type', 'application/json');
  if (token) headers.set('Authorization', `Bearer ${token}`);
  const res = await fetch(`${API}${path}`, { ...opts, headers });
  const json = (await res.json()) as {
    success: boolean;
    data?: any;
    error?: { message: string };
  };
  if (!json.success) throw new Error(`${path}: ${JSON.stringify(json.error)}`);
  return json.data;
}

async function main() {
  await mongoose.connect('mongodb://127.0.0.1:27017/outreach_task');

  await Promise.all([
    Prospect.deleteMany({ email: /smoke\.test/ }),
    Mailbox.deleteMany({ email: 'dryrun@smoke.test' }),
  ]);

  const login = await api('/api/auth/login', {
    method: 'POST',
    body: JSON.stringify({ email: 'admin@example.com', password: 'admin123456' }),
  });
  const token = login.token as string;
  console.log('login ok');

  const mailbox = await Mailbox.create({
    email: 'dryrun@smoke.test',
    nylasGrantId: 'grant_smoke_dryrun',
    status: 'connected',
    dailyLimit: 20,
    sentToday: 0,
    dayKey: new Date().toISOString().slice(0, 10),
  });

  const campaign = await api(
    '/api/campaigns',
    {
      method: 'POST',
      body: JSON.stringify({
        name: 'Smoke DRY_RUN',
        mailboxId: mailbox._id.toString(),
        steps: [
          {
            stepNumber: 1,
            delayMinutes: 0,
            subject: 'Hi {{firstName}}',
            body: 'Hello {{firstName}} at {{company}}',
          },
          {
            stepNumber: 2,
            delayMinutes: 5,
            subject: 'Follow {{firstName}}',
            body: 'Bump for {{company}}',
          },
        ],
      }),
    },
    token
  );
  console.log('campaign', campaign._id);

  const names = [
    ['Aisha', 'Khan'],
    ['Rohan', 'Mehta'],
    ['Priya', 'Nair'],
    ['Daniel', 'Okoye'],
    ['Sara', 'Ali'],
  ];
  const prospects = [];
  for (const [i, name] of names.entries()) {
    const p = await Prospect.create({
      campaignId: campaign._id,
      mailboxId: mailbox._id,
      firstName: name[0],
      lastName: name[1],
      email: `smoke.test.${i + 1}@example.com`,
      company: 'Acme',
      title: 'Lead',
      status: 'pending',
      currentStep: 0,
    });
    prospects.push(p);
  }
  console.log('prospects', prospects.length);

  const activated = await api(`/api/campaigns/${campaign._id}/activate`, { method: 'POST' }, token);
  console.log('activated jobs', activated.jobsCreated);

  await new Promise((r) => setTimeout(r, 10000));

  const sent = await EmailConversation.countDocuments({
    campaignId: campaign._id,
    direction: 'outbound',
    status: 'sent',
  });
  const jobsSent = await SendJob.countDocuments({ campaignId: campaign._id, status: 'sent' });
  const nextQueued = await SendJob.countDocuments({
    campaignId: campaign._id,
    stepNumber: 2,
    status: { $in: ['queued', 'published'] },
  });
  console.log({ sent, jobsSent, nextQueued });

  const p0 = prospects[0];
  await p0.updateOne({
    lastProviderThreadId: 'thread_demo_abc',
    status: 'contacted',
    currentStep: 1,
  });

  const webhook = {
    id: `evt_smoke_${Date.now()}`,
    type: 'message.created',
    data: {
      object: {
        id: `msg_inbound_smoke_${Date.now()}`,
        thread_id: 'thread_demo_abc',
        subject: 'Re: Hi Aisha',
        from: [{ name: 'Aisha Khan', email: p0.email }],
        to: [{ name: 'You', email: 'dryrun@smoke.test' }],
        body: 'Sounds good — can we do a quick call Thursday?',
        snippet: 'Sounds good — can we do a quick call Thursday?',
        date: Math.floor(Date.now() / 1000),
      },
    },
  };

  const wh = await fetch(`${API}/api/webhooks/nylas`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(webhook),
  });
  console.log('webhook status', wh.status, await wh.json());

  await new Promise((r) => setTimeout(r, 4000));

  const inbound = await EmailConversation.findOne({ prospectId: p0._id, direction: 'inbound' });
  const refreshed = await Prospect.findById(p0._id);
  const cancelled = await SendJob.countDocuments({ prospectId: p0._id, status: 'cancelled' });
  console.log({
    inboundStatus: inbound?.status,
    classification: inbound?.classification,
    prospectStatus: refreshed?.status,
    cancelled,
  });

  if (sent < 1) throw new Error('No outbound sends');
  if (!inbound || inbound.status !== 'replied') throw new Error('No inbound conversation');
  if (refreshed?.status !== 'replied') throw new Error('Prospect not replied');
  if (inbound.classification !== 'INTERESTED') throw new Error('Bad classification');

  console.log('SMOKE OK');
  await mongoose.disconnect();
}

main().catch(async (err) => {
  console.error(err);
  await mongoose.disconnect().catch(() => undefined);
  process.exit(1);
});
