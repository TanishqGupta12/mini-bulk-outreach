'use client';

import Link from 'next/link';
import { useCallback, useState } from 'react';
import { api } from '@/lib/api';
import { usePolling } from '@/lib/usePolling';

type Campaign = {
  _id: string;
  name: string;
  status: string;
  steps: Array<{ stepNumber: number }>;
  mailboxId?: { email?: string } | string;
  createdAt: string;
};

export default function CampaignsPage() {
  const [campaigns, setCampaigns] = useState<Campaign[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    const res = await api<Campaign[]>('/api/campaigns');
    if (res.success) setCampaigns(res.data);
    else setError(res.error.message);
  }, []);

  usePolling(load, 3000);

  async function remove(id: string, name: string) {
    if (
      !confirm(
        `Delete campaign "${name}" and all its prospects, jobs, and conversations?`
      )
    ) {
      return;
    }
    setBusy(true);
    setError(null);
    setMessage(null);
    const res = await api(`/api/campaigns/${id}`, { method: 'DELETE' });
    setBusy(false);
    if (!res.success) setError(res.error.message);
    else {
      setMessage('Campaign deleted.');
      void load();
    }
  }

  return (
    <div>
      <div className="page-header">
        <div>
          <h1>Campaigns</h1>
          <p className="muted">Create sequences, import prospects, activate sends.</p>
        </div>
        <Link className="btn" href="/campaigns/new">
          New campaign
        </Link>
      </div>
      {error && <div className="error">{error}</div>}
      {message && <div className="card" style={{ background: '#e6f4ef' }}>{message}</div>}
      <div className="card">
        {campaigns.length === 0 ? (
          <div className="empty">No campaigns yet.</div>
        ) : (
          <table className="table">
            <thead>
              <tr>
                <th>Name</th>
                <th>Status</th>
                <th>Steps</th>
                <th>Mailbox</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {campaigns.map((c) => (
                <tr key={c._id}>
                  <td>{c.name}</td>
                  <td>
                    <span className={`badge ${c.status}`}>{c.status}</span>
                  </td>
                  <td>{c.steps?.length ?? 0}</td>
                  <td>
                    {typeof c.mailboxId === 'object' ? c.mailboxId?.email : c.mailboxId}
                  </td>
                  <td>
                    <div className="row">
                      <Link href={`/campaigns/${c._id}`}>Open</Link>
                      <button
                        className="btn danger"
                        disabled={busy}
                        onClick={() => void remove(c._id, c.name)}
                      >
                        Delete
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}
