'use client';

import { useParams, useRouter } from 'next/navigation';
import { useCallback, useState } from 'react';
import { api } from '@/lib/api';
import { splitReplyBody } from '@/lib/emailReply';
import { usePolling } from '@/lib/usePolling';

type Prospect = {
  _id: string;
  firstName: string;
  lastName: string;
  email: string;
  company: string;
  status: string;
  currentStep: number;
  classification?: string;
  repliedAt?: string;
  lastProviderThreadId?: string;
};

type Conversation = {
  _id: string;
  direction: 'outbound' | 'inbound';
  status: string;
  subject: string;
  snippet?: string;
  bodyText?: string;
  stepNumber?: number;
  classification?: string;
  providerMessageId?: string;
  threadId?: string;
  sentAt?: string;
  repliedAt?: string;
  createdAt: string;
};

export default function ProspectDetailPage() {
  const params = useParams();
  const router = useRouter();
  const id = String(params.id);
  const [prospect, setProspect] = useState<Prospect | null>(null);
  const [conversations, setConversations] = useState<Conversation[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    const res = await api<{ prospect: Prospect; conversations: Conversation[] }>(
      `/api/prospects/${id}`
    );
    if (res.success) {
      setProspect(res.data.prospect);
      setConversations(res.data.conversations);
      setError(null);
    } else setError(res.error.message);
  }, [id]);

  usePolling(load, 3000);

  async function removeProspect() {
    if (!confirm('Delete this prospect and related jobs/conversations?')) return;
    setBusy(true);
    const res = await api(`/api/prospects/${id}`, { method: 'DELETE' });
    setBusy(false);
    if (!res.success) setError(res.error.message);
    else router.push('/campaigns');
  }

  if (error && !prospect) return <div className="error">{error}</div>;
  if (!prospect) return <div className="muted">Loading…</div>;

  return (
    <div className="stack">
      <div className="page-header">
        <div>
          <h1>
            {prospect.firstName} {prospect.lastName}
          </h1>
          <p className="muted">
            {prospect.email} · {prospect.company} ·{' '}
            <span className={`badge ${prospect.status}`}>{prospect.status}</span> · step{' '}
            {prospect.currentStep}
            {prospect.classification && (
              <>
                {' '}
                · <span className={`badge ${prospect.classification}`}>{prospect.classification}</span>
              </>
            )}
          </p>
        </div>
        <button className="btn danger" disabled={busy} onClick={() => void removeProspect()}>
          Delete
        </button>
      </div>

      {error && <div className="error">{error}</div>}

      <div className="card">
        <h3 style={{ marginTop: 0 }}>Conversation timeline</h3>
        <p className="muted">Reads from EmailConversation (outbound + inbound).</p>
        {conversations.length === 0 ? (
          <div className="empty">No messages yet.</div>
        ) : (
          <div className="timeline">
            {conversations.map((c) => {
              const isInbound = c.direction === 'inbound';
              const { reply, quoted } = isInbound
                ? splitReplyBody(c.bodyText || c.snippet || '')
                : { reply: c.bodyText || c.snippet || '', quoted: '' };

              return (
                <div key={c._id} className={`timeline-item ${c.direction}`}>
                  <div className="row">
                    <span className={`badge ${c.status}`}>
                      {isInbound ? 'their reply' : 'you sent'}
                    </span>
                    <span className={`badge ${c.status}`}>{c.status}</span>
                    {c.stepNumber != null && <span className="badge">step {c.stepNumber}</span>}
                    {c.classification && (
                      <span className={`badge ${c.classification}`}>{c.classification}</span>
                    )}
                    <span className="muted" style={{ fontSize: '0.85rem' }}>
                      {new Date(c.sentAt || c.repliedAt || c.createdAt).toLocaleString()}
                    </span>
                  </div>
                  <strong>{c.subject}</strong>
                  {isInbound ? (
                    <>
                      <p className="reply-text">{reply || '(empty reply)'}</p>
                      {quoted && (
                        <details className="quoted-mail">
                          <summary>Quoted original email</summary>
                          <pre>{quoted}</pre>
                        </details>
                      )}
                    </>
                  ) : (
                    <p style={{ whiteSpace: 'pre-wrap' }}>{reply}</p>
                  )}
                  <div className="muted" style={{ fontSize: '0.8rem' }}>
                    msg: {c.providerMessageId || '—'} · thread: {c.threadId || '—'}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
