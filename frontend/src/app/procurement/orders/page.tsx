import { redirect } from 'next/navigation';

import { appRoutes } from '@/lib/routes';

export default function PurchaseOrdersPage() {
  redirect(appRoutes.importOrders);
}
