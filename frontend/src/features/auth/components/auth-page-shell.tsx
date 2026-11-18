import { Building2, CheckCircle2, ShieldCheck } from 'lucide-react';
import Link from 'next/link';
import type { ReactNode } from 'react';

import { appRoutes } from '@/lib/routes';

interface AuthPageShellProps {
  eyebrow: string;
  title: string;
  description: string;
  children: ReactNode;
}

const benefits = [
  { icon: Building2, text: 'Quản lý nghiệp vụ tập trung' },
  { icon: CheckCircle2, text: 'Quy trình rõ ràng, dễ kiểm soát' },
  { icon: ShieldCheck, text: 'Phân quyền và bảo mật theo vai trò' },
];

export function AuthPageShell({ eyebrow, title, description, children }: AuthPageShellProps) {
  return (
    <main className="grid min-h-screen bg-white lg:grid-cols-[minmax(360px,0.9fr)_minmax(520px,1.1fr)]">
      <aside className="hidden border-r border-slate-200 bg-slate-50 lg:flex lg:flex-col lg:justify-between lg:px-12 lg:py-10 xl:px-16 xl:py-14">
        <Link className="flex w-fit items-center gap-3 text-slate-950" href={appRoutes.login}>
          <span className="grid size-10 place-items-center rounded-xl bg-blue-700 text-sm font-bold text-white">
            B2B
          </span>
          <span className="font-semibold tracking-tight">B2B System</span>
        </Link>

        <div className="max-w-md">
          <p className="text-xs font-semibold uppercase tracking-[0.16em] text-blue-700">
            Không gian vận hành doanh nghiệp
          </p>
          <h2 className="mt-4 text-3xl font-semibold leading-tight tracking-[-0.03em] text-slate-950 xl:text-4xl">
            Mọi hoạt động kinh doanh trong một hệ thống thống nhất.
          </h2>
          <ul className="mt-8 space-y-4">
            {benefits.map(({ icon: Icon, text }) => (
              <li className="flex items-center gap-3 text-sm text-slate-600" key={text}>
                <span className="grid size-9 shrink-0 place-items-center rounded-xl border border-slate-200 bg-white text-blue-700">
                  <Icon aria-hidden="true" className="size-4" />
                </span>
                {text}
              </li>
            ))}
          </ul>
        </div>

        <p className="text-xs text-slate-500">© 2026 B2B System · Internal operations</p>
      </aside>

      <section className="flex min-h-screen items-center justify-center px-5 py-10 sm:px-10 lg:px-16">
        <div className="w-full max-w-md">
          <Link
            aria-label="B2B System - Đăng nhập"
            className="mb-10 flex w-fit items-center gap-3 text-slate-950 lg:hidden"
            href={appRoutes.login}
          >
            <span className="grid size-10 place-items-center rounded-xl bg-blue-700 text-sm font-bold text-white">
              B2B
            </span>
            <span className="font-semibold">B2B System</span>
          </Link>

          <header className="mb-8">
            <p className="text-sm font-semibold text-blue-700">{eyebrow}</p>
            <h1 className="mt-2 text-3xl font-semibold tracking-[-0.025em] text-slate-950">
              {title}
            </h1>
            <p className="mt-3 text-sm leading-6 text-slate-600">{description}</p>
          </header>

          {children}

          <p className="mt-8 border-t border-slate-200 pt-6 text-xs leading-5 text-slate-500">
            Cần hỗ trợ? Liên hệ quản trị viên hệ thống của doanh nghiệp.
          </p>
        </div>
      </section>
    </main>
  );
}
