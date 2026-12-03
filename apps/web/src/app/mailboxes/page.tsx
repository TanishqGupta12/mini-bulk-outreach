import { Suspense } from 'react';
import MailboxesClient from './MailboxesClient';

export default function MailboxesPage() {
  return (
    <Suspense fallback={<div className="muted">Loading…</div>}>
      <MailboxesClient />
    </Suspense>
  );
}
