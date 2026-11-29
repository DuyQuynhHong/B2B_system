import Link from 'next/link';
import type { ReactNode } from 'react';

import { appRoutes } from '@/lib/routes';

interface AuthPageShellProps {
  eyebrow: string;
  title: string;
  description: string;
  children: ReactNode;
}

export function AuthPageShell({ eyebrow, title, description, children }: AuthPageShellProps) {
  return (
    <main className="auth-layout">
      <section className="auth-content">
        <div className="auth-content-inner">
          <Link className="auth-brand" href={appRoutes.landing}>
            <span className="auth-brand-mark">iK</span>
            <span>iKiot</span>
          </Link>

          <header className="auth-page-heading">
            <p>{eyebrow}</p>
            <h1>{title}</h1>
            <span>{description}</span>
          </header>

          {children}
        </div>
      </section>

      <aside className="auth-visual" aria-label="iKiot introduction">
        <div className="auth-visual-shape auth-visual-shape-one" />
        <div className="auth-visual-shape auth-visual-shape-two" />
        <p>Welcome to iKiot.</p>
      </aside>
    </main>
  );
}
