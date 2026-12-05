import { ShoppingCart } from 'lucide-react';
import Link from 'next/link';
import type { ReactNode } from 'react';

import { appRoutes } from '@/lib/routes';

interface AuthPageShellProps {
  eyebrow?: string;
  title: string;
  description: string;
  children: ReactNode;
  variant?: 'login' | 'register';
}

export function AuthPageShell({
  eyebrow,
  title,
  description,
  children,
  variant,
}: AuthPageShellProps) {
  return (
    <main className="auth-layout" data-variant={variant}>
      <section className="auth-content">
        <div className="auth-content-inner">
          {variant === 'register' ? null : (
            <Link className="auth-brand" href={appRoutes.landing}>
              <span className="auth-brand-mark" aria-hidden="true">
                {variant === 'login' ? <ShoppingCart size={17} /> : 'DH'}
              </span>
              <span>DH Kiot</span>
            </Link>
          )}

          <header className="auth-page-heading">
            {eyebrow ? <p>{eyebrow}</p> : null}
            <h1>{title}</h1>
            <span>{description}</span>
          </header>

          {children}
        </div>
      </section>

      {variant === 'register' ? null : (
        <aside className="auth-visual" aria-label="DH Kiot introduction">
          <div className="auth-visual-shape auth-visual-shape-one" />
          <div className="auth-visual-shape auth-visual-shape-two" />
          <p>Welcome to DH Kiot.</p>
        </aside>
      )}
    </main>
  );
}
