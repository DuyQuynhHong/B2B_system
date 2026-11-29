import { redirect } from 'next/navigation';

import { staffRoutes } from '@/lib/routes';

export default function StaffPage() {
  redirect(staffRoutes.checkIn);
}
