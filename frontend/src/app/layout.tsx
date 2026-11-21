import type { Metadata } from 'next';
import type { ReactNode } from 'react';

import { AppProviders } from './providers';
import './globals.css';

export const metadata: Metadata = {
  title: { default: 'iKiot', template: '%s | iKiot' },
  description: 'Hệ thống quản lý bán hàng iKiot.',
};

type RootLayoutProps = Readonly<{ children: ReactNode }>;

export default function RootLayout({ children }: RootLayoutProps) {
  return (
    <html lang="vi">
      <body>
        <AppProviders>{children}</AppProviders>
      </body>
    </html>
  );
}
