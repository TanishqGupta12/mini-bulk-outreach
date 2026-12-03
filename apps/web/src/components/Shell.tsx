'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect } from 'react';
import { useAuth } from '@/lib/auth';
import { LiveLabel } from '@/components/LiveLabel';

const links = [
  { href: '/', label: 'Dashboard' },
  { href: '/mailboxes', label: 'Mailboxes' },
  { href: '/campaigns', label: 'Campaigns' },
  { href: '/inbox', label: 'Inbox' },
  { href: '/jobs', label: 'Jobs' },
  { href: '/settings', label: 'Settings' },
];

export function Shell({ children }: { children: React.ReactNode }) {
  const { user, loading, logout } = useAuth();
  const pathname = usePathname();
  const router = useRouter();

  useEffect(() => {
    if (!loading && !user && pathname !== '/login') {
      router.replace('/login');
    }
  }, [loading, user, pathname, router]);

  if (pathname === '/login') return <>{children}</>;

  if (loading) {
    return <div className="login-wrap muted">Loading…</div>;
  }

  if (!user) return null;

  return (
    <div className="app-shell">
      <aside className="sidebar">
        <div className="brand">Outreach Mini</div>
        <nav className="nav">
          {links.map((l) => (
            <Link
              key={l.href}
              href={l.href}
              className={pathname === l.href || pathname.startsWith(l.href + '/') ? 'active' : ''}
            >
              {l.label}
            </Link>
          ))}
        </nav>
        <div style={{ marginTop: 'auto', padding: '0.5rem' }}>
          <div className="muted" style={{ color: '#9fb3c8', fontSize: '0.85rem' }}>
            {user.email}
          </div>
          <button className="btn secondary" style={{ marginTop: '0.5rem', width: '100%' }} onClick={logout}>
            Log out
          </button>
        </div>
      </aside>
      <main className="main">
        <div className="live-bar">
          <LiveLabel />
        </div>
        {children}
      </main>
    </div>
  );
}
