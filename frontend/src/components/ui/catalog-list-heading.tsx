import Link from 'next/link';
import type { ReactNode } from 'react';

import { WorkspacePageTitle } from '@/features/workspace/components/workspace-page-title';
import { appRoutes } from '@/lib/routes';

interface CatalogListHeadingProps {
  section: string;
  title: string;
  scoped?: boolean;
  description?: string;
  homeHref?: string;
  sectionHref?: string;
  actions?: ReactNode;
}

export function CatalogListHeading({
  section,
  title,
  scoped = false,
  description,
  homeHref = appRoutes.dashboard,
  sectionHref,
  actions,
}: CatalogListHeadingProps) {
  return (
    <header className="catalog-list-heading">
      <nav aria-label="Đường dẫn" className="ikiot-breadcrumb">
        <Link className="breadcrumb-home" href={homeHref}>
          Trang chủ
        </Link>
        <span aria-hidden="true">›</span>
        {sectionHref ? <Link href={sectionHref}>{section}</Link> : <span>{section}</span>}
        <span aria-hidden="true">›</span>
        <strong aria-current="page">{title}</strong>
      </nav>
      <div className="ikiot-page-heading">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">
            {scoped ? <WorkspacePageTitle title={title} /> : title}
          </h1>
          {description ? <p className="text-sm text-muted">{description}</p> : null}
        </div>
        {actions ? <div className="ikiot-heading-actions record-actions">{actions}</div> : null}
      </div>
    </header>
  );
}
