import type { Metadata } from 'next';
import { Inter } from 'next/font/google';
import type { ReactNode } from 'react';

import { themeStorageKey } from '@/features/workspace/theme-storage';

import { AppProviders } from './providers';
import './globals.css';

export const metadata: Metadata = {
  applicationName: 'DH Kiot',
  title: { default: 'DH Kiot', template: '%s | DH Kiot' },
  description: 'Hệ thống quản lý bán hàng DH Kiot.',
};

// Phông Inter tải sẵn (tiếng Việt), dùng qua biến --font-inter trong ikiot-theme.css.
const inter = Inter({
  subsets: ['latin', 'vietnamese'],
  variable: '--font-inter',
  display: 'swap',
});

type RootLayoutProps = Readonly<{ children: ReactNode }>;

const initializeTheme = `
  (() => {
    let theme = 'light';
    try {
      const saved = JSON.parse(localStorage.getItem(${JSON.stringify(themeStorageKey)}) || 'null');
      if (saved?.state?.theme === 'dark') {
        theme = 'dark';
      }
    } catch {}
    document.documentElement.setAttribute('theme', theme);
    document.documentElement.classList.toggle('dark', theme === 'dark');
  })();
`;

export default function RootLayout({ children }: RootLayoutProps) {
  return (
    <html className={inter.variable} lang="vi" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: initializeTheme }} />
      </head>
      <body>
        <AppProviders>{children}</AppProviders>
      </body>
    </html>
  );
}
