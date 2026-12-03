'use client';

import { useCallback, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { api } from '@/lib/api';
import { usePolling } from '@/lib/usePolling';

type Mailbox = {
  _id: string;
  email: string;
  status: string;
  dailyLimit: number;
  sentToday: number;
  dayKey: string;
};

export default function MailboxesClient() {
  const [mailboxes, setMailboxes] = useState<Mailbox[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const params = useSearchParams();

  const load = useCallback(async () => {
    const res = await api<Mailbox[]>('/api/mailboxes');
    if (res.success) setMailboxes(res.data);
    else setError(res.error.message);
  }, []);

  usePolling(load, 3000);

  async function connect() {
    setBusy(true);
    setError(null);
    const res = await api<{ url: string }>('/api/mailboxes/nylas/connect');
    setBusy(false);
    if (!res.success) {
      setError(res.error.message);
      return;
    }
    window.location.href = res.data.url;
  }

  async function disconnect(id: string) {
    const res = await api(`/api/mailboxes/${id}/disconnect`, { method: 'POST' });
    if (!res.success) setError(res.error.message);
    else void load();
  }

  async function remove(id: string) {
    if (!confirm('Delete this mailbox record?')) return;
    setBusy(true);
    setError(null);
    setMessage(null);
    const res = await api(`/api/mailboxes/${id}`, { method: 'DELETE' });
    setBusy(false);
    if (!res.success) setError(res.error.message);
    else {
      setMessage('Mailbox deleted.');
      void load();
    }
  }

  return (
    <div>
      <div className="page-header">
        <div>
          <h1>Mailboxes</h1>
          <p className="muted">Connect a real mailbox via Nylas OAuth.</p>
        </div>
        <button className="btn" onClick={connect} disabled={busy}>
          {busy ? 'Redirecting…' : 'Connect with Nylas'}
        </button>
      </div>
      {params.get('connected') && (
        <div className="card" style={{ marginBottom: '1rem', background: '#e6f4ef' }}>
          Connected {params.get('email')}
        </div>
      )}
      {params.get('error') && <div className="error">OAuth failed. Check Nylas credentials.</div>}
      {error && <div className="error">{error}</div>}
      {message && <div className="card" style={{ background: '#e6f4ef' }}>{message}</div>}
      <div className="card">
        {mailboxes.length === 0 ? (
          <div className="empty">No mailboxes connected yet.</div>
        ) : (
          <table className="table">
            <thead>
              <tr>
                <th>Email</th>
                <th>Status</th>
                <th>Quota</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {mailboxes.map((m) => (
                <tr key={m._id}>
                  <td>{m.email}</td>
                  <td>
                    <span className={`badge ${m.status}`}>{m.status}</span>
                  </td>
                  <td>
                    {m.sentToday}/{m.dailyLimit} ({m.dayKey})
                  </td>
                  <td>
                    <div className="row">
                      {m.status === 'connected' && (
                        <button className="btn secondary" onClick={() => void disconnect(m._id)}>
                          Disconnect
                        </button>
                      )}
                      <button
                        className="btn danger"
                        disabled={busy}
                        onClick={() => void remove(m._id)}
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
