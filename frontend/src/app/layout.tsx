import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import '@fontsource/inter/400.css';
import '@fontsource/inter/500.css';
import '@fontsource/inter/600.css';
import { Providers } from '@/components/providers';
import { getApiBaseUrl } from '@/lib/env';
import './globals.css';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
  title: { default: 'B2B Workspace', template: '%s · B2B Workspace' },
  description: 'Quản lý hoạt động mua bán, kho, giao hàng và công nợ B2B.',
};

export default function RootLayout({ children }: { children: ReactNode }) {
  let configurationError: string | undefined;

  try {
    getApiBaseUrl();
  } catch (error) {
    configurationError = error instanceof Error ? error.message : 'Cấu hình API chưa hợp lệ.';
  }

  return (
    <html lang="vi">
      <body>
        {configurationError ? (
          <main className="configuration-page">
            <div className="card p-6">
              <h1>Chưa cấu hình kết nối API</h1>
              <p className="mt-4" role="alert">
                {configurationError}
              </p>
              <p className="mt-4 text-sm text-muted">
                Tạo frontend/.env từ frontend/.env.example, đặt URL backend gồm tiền tố /api/v1 rồi
                khởi động lại FE. Không có URL mặc định ngầm.
              </p>
            </div>
          </main>
        ) : (
          <Providers>{children}</Providers>
        )}
      </body>
    </html>
  );
}
