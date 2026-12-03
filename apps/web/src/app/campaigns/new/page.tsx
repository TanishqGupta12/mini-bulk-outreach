'use client';

import { FormEvent, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { api } from '@/lib/api';

type Mailbox = { _id: string; email: string; status: string };
type Step = {
  stepNumber: number;
  subject: string;
  body: string;
  delayMinutes: number;
  enabled: boolean;
};

const defaultSteps: Step[] = [
  {
    stepNumber: 1,
    delayMinutes: 0,
    enabled: true,
    subject: '{{firstName}}, quick idea for {{company}}',
    body: 'Hi {{firstName}},\n\nI noticed {{company}} and thought a short note might be useful.\n\nOpen to a 15-min chat this week?\n\nBest',
  },
  {
    stepNumber: 2,
    delayMinutes: 5,
    enabled: true,
    subject: 'Re: {{firstName}}, quick idea for {{company}}',
    body: 'Hi {{firstName}},\n\nJust bumping this in case it got buried.\n\nBest',
  },
  {
    stepNumber: 3,
    delayMinutes: 5,
    enabled: true,
    subject: 'Should I close the loop, {{firstName}}?',
    body: 'Hi {{firstName}},\n\nI will close the loop here unless this is still relevant for {{company}}.\n\nThanks',
  },
];

export default function NewCampaignPage() {
  const router = useRouter();
  const [mailboxes, setMailboxes] = useState<Mailbox[]>([]);
  const [name, setName] = useState('Demo Outreach');
  const [mailboxId, setMailboxId] = useState('');
  const [steps, setSteps] = useState<Step[]>(defaultSteps);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const enabledCount = steps.filter((s) => s.enabled).length;

  useEffect(() => {
    api<Mailbox[]>('/api/mailboxes').then((res) => {
      if (res.success) {
        setMailboxes(res.data.filter((m) => m.status === 'connected'));
        if (res.data[0]) setMailboxId(res.data[0]._id);
      }
    });
  }, []);

  function updateStep(index: number, patch: Partial<Step>) {
    setSteps((prev) => prev.map((s, i) => (i === index ? { ...s, ...patch } : s)));
  }

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);

    const activeSteps = steps
      .filter((s) => s.enabled)
      .map((s, i) => ({
        stepNumber: i + 1,
        subject: s.subject,
        body: s.body,
        delayMinutes: s.delayMinutes,
      }));

    if (activeSteps.length < 2) {
      setBusy(false);
      setError('Enable at least 2 steps.');
      return;
    }

    const res = await api<{ _id: string }>('/api/campaigns', {
      method: 'POST',
      body: JSON.stringify({ name, mailboxId, steps: activeSteps }),
    });
    setBusy(false);
    if (!res.success) {
      setError(res.error.message);
      return;
    }
    router.push(`/campaigns/${res.data._id}`);
  }

  return (
    <div>
      <div className="page-header">
        <div>
          <h1>Create campaign</h1>
          <p className="muted">
            Enable at least 2 steps. Disabled steps are hidden from the sequence. Use{' '}
            {'{{firstName}}'} and {'{{company}}'}.
          </p>
        </div>
      </div>
      <form className="form card" onSubmit={onSubmit}>
        <label>
          Name
          <input value={name} onChange={(e) => setName(e.target.value)} required />
        </label>
        <label>
          Mailbox
          <select value={mailboxId} onChange={(e) => setMailboxId(e.target.value)} required>
            <option value="">Select mailbox</option>
            {mailboxes.map((m) => (
              <option key={m._id} value={m._id}>
                {m.email}
              </option>
            ))}
          </select>
        </label>
        <p className="muted" style={{ margin: 0 }}>
          {enabledCount} of {steps.length} steps enabled
        </p>
        {steps.map((step, idx) => (
          <div
            key={step.stepNumber}
            className="card"
            style={{
              background: step.enabled ? '#f8fafc' : '#f1f5f9',
              opacity: step.enabled ? 1 : 0.75,
            }}
          >
            <div className="row" style={{ justifyContent: 'space-between', marginBottom: step.enabled ? '0.75rem' : 0 }}>
              <h3 style={{ margin: 0 }}>
                Step {step.stepNumber}
                {!step.enabled && <span className="muted"> · disabled</span>}
              </h3>
              <label className="row" style={{ gap: '0.5rem', margin: 0, fontWeight: 500 }}>
                <input
                  type="checkbox"
                  checked={step.enabled}
                  onChange={(e) => updateStep(idx, { enabled: e.target.checked })}
                />
                Enabled
              </label>
            </div>
            {step.enabled && (
              <>
                <label>
                  Delay (minutes from previous send; step 1 from activation)
                  <input
                    type="number"
                    min={0}
                    value={step.delayMinutes}
                    onChange={(e) => updateStep(idx, { delayMinutes: Number(e.target.value) })}
                  />
                </label>
                <label>
                  Subject
                  <input
                    value={step.subject}
                    onChange={(e) => updateStep(idx, { subject: e.target.value })}
                    required
                  />
                </label>
                <label>
                  Body
                  <textarea
                    value={step.body}
                    onChange={(e) => updateStep(idx, { body: e.target.value })}
                    required
                  />
                </label>
              </>
            )}
          </div>
        ))}
        {error && <div className="error">{error}</div>}
        <button className="btn" type="submit" disabled={busy || !mailboxId || enabledCount < 2}>
          {busy ? 'Saving…' : 'Create campaign'}
        </button>
      </form>
    </div>
  );
}
