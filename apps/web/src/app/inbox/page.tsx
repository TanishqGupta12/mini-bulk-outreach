'use client';

import Link from 'next/link';
import { useCallback, useState } from 'react';
import { api } from '@/lib/api';
import { splitReplyBody } from '@/lib/emailReply';
import { usePolling } from '@/lib/usePolling';

type InboxItem = {
  _id: string;
  subject: string;
  snippet?: string;
  bodyText?: string;
  bodyHtml?: string;
  classification?: string;
  repliedAt?: string;
  createdAt: string;
  prospectId?: { _id: string; firstName: string; lastName: string; email: string };
  campaignId?: { _id: string; name: string };
};

export default function InboxPage() {
  const [items, setItems] = useState<InboxItem[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    const res = await api<InboxItem[]>('/api/inbox');
    if (res.success) setItems(res.data);
    else setError(res.error.message);
  }, []);

  usePolling(load, 3000);

  const selected = items.find((item) => item._id === selectedId) ?? null;

  async function remove(id: string) {
    if (!confirm('Delete this inbox reply?')) return;
    setBusy(true);
    setError(null);
    setMessage(null);
    const res = await api(`/api/inbox/${id}`, { method: 'DELETE' });
    setBusy(false);
    if (!res.success) setError(res.error.message);
    else {
      if (selectedId === id) setSelectedId(null);
      setMessage('Inbox item deleted.');
      void load();
    }
  }

  async function clearAll() {
    if (!confirm('Delete all inbox replies?')) return;
    setBusy(true);
    setError(null);
    setMessage(null);
    const res = await api<{ deleted: number }>('/api/inbox', { method: 'DELETE' });
    setBusy(false);
    if (!res.success) setError(res.error.message);
    else {
      setSelectedId(null);
      setMessage(`Deleted ${res.data.deleted} inbox item(s).`);
      void load();
    }
  }

  return (
    <div>
      <div className="page-header">
        <div>
          <h1>Inbox</h1>
          <p className="muted">Matched inbound replies from EmailConversation.</p>
        </div>
        <button className="btn danger" disabled={busy || items.length === 0} onClick={() => void clearAll()}>
          Clear inbox
        </button>
      </div>
      {error && <div className="error">{error}</div>}
      {message && <div className="card" style={{ background: '#e6f4ef' }}>{message}</div>}
      <div className="card">
        {items.length === 0 ? (
          <div className="empty">No replies yet.</div>
        ) : (
          <table className="table">
            <thead>
              <tr>
                <th>From</th>
                <th>Campaign</th>
                <th>Snippet</th>
                <th>Classification</th>
                <th>When</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {items.map((item) => (
                <tr key={item._id}>
                  <td>
                    {item.prospectId ? (
                      <Link href={`/prospects/${item.prospectId._id}`}>
                        {item.prospectId.firstName} {item.prospectId.lastName}
                        <div className="muted">{item.prospectId.email}</div>
                      </Link>
                    ) : (
                      '—'
                    )}
                  </td>
                  <td>
                    {item.campaignId ? (
                      <Link href={`/campaigns/${item.campaignId._id}`}>{item.campaignId.name}</Link>
                    ) : (
                      '—'
                    )}
                  </td>
                  <td>
                    {splitReplyBody(item.bodyText || item.snippet || '').reply ||
                      item.snippet ||
                      item.subject}
                  </td>
                  <td>
                    {item.classification ? (
                      <span className={`badge ${item.classification}`}>{item.classification}</span>
                    ) : (
                      '—'
                    )}
                  </td>
                  <td>{new Date(item.repliedAt || item.createdAt).toLocaleString()}</td>
                  <td>
                    <div className="row" style={{ gap: '0.5rem', justifyContent: 'flex-end' }}>
                      <button
                        className="btn secondary"
                        type="button"
                        onClick={() => setSelectedId(item._id === selectedId ? null : item._id)}
                      >
                        {item._id === selectedId ? 'Hide' : 'View'}
                      </button>
                      <button
                        className="btn danger"
                        disabled={busy}
                        onClick={() => void remove(item._id)}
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

      {selected && (
        <div className="card" style={{ marginTop: '1rem' }}>
          <div className="page-header" style={{ marginBottom: '0.75rem' }}>
            <div>
              <h3 style={{ margin: 0 }}>Reply details</h3>
              <p className="muted" style={{ margin: '0.25rem 0 0' }}>
                {selected.prospectId
                  ? `${selected.prospectId.firstName} ${selected.prospectId.lastName} · ${selected.prospectId.email}`
                  : 'Unknown prospect'}
                {selected.campaignId ? ` · ${selected.campaignId.name}` : ''}
              </p>
            </div>
            <div className="row" style={{ gap: '0.5rem' }}>
              {selected.prospectId && (
                <Link className="btn secondary" href={`/prospects/${selected.prospectId._id}`}>
                  Full conversation
                </Link>
              )}
              <button className="btn secondary" type="button" onClick={() => setSelectedId(null)}>
                Close
              </button>
            </div>
          </div>
          <div className="row" style={{ gap: '0.5rem', marginBottom: '0.75rem' }}>
            {selected.classification && (
              <span className={`badge ${selected.classification}`}>{selected.classification}</span>
            )}
            <span className="muted" style={{ fontSize: '0.85rem' }}>
              {new Date(selected.repliedAt || selected.createdAt).toLocaleString()}
            </span>
          </div>
          <strong>{selected.subject}</strong>
          {(() => {
            const { reply, quoted } = splitReplyBody(
              selected.bodyText || selected.snippet || ''
            );
            return (
              <>
                <p className="muted" style={{ margin: '0.75rem 0 0.25rem' }}>
                  Their reply
                </p>
                <p className="reply-text">{reply || 'No reply body stored.'}</p>
                {quoted && (
                  <details className="quoted-mail">
                    <summary>Quoted original email</summary>
                    <pre>{quoted}</pre>
                  </details>
                )}
              </>
            );
          })()}
        </div>
      )}
    </div>
  );
}
