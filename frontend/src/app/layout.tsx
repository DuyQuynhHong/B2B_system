import type { Metadata } from 'next';
import type { ReactNode } from 'react';

import { AppProviders } from './providers';
import './globals.css';

export const metadata: Metadata = {
  title: { default: 'B2B System', template: '%s | B2B System' },
  description: 'Nền tảng quản lý hoạt động kinh doanh B2B tập trung.',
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
