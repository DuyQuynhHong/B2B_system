import { queryOptions } from '@tanstack/react-query';

import { apiEndpoints } from '@/lib/api/endpoints';

import { getResource } from './retail.api';

type Shipper = { id: string; fullName: string };

export function deliveryShippersQuery(deliveryId: string, userId?: string) {
  return queryOptions({
    queryKey: ['delivery-shippers', userId, deliveryId],
    queryFn: () => getResource<Shipper[]>(apiEndpoints.deliveries.shippers(deliveryId)),
  });
}

export function branchShippersQuery(branchId: string, userId?: string) {
  return queryOptions({
    queryKey: ['delivery-shippers', userId, 'branch', branchId],
    queryFn: () => getResource<Shipper[]>(apiEndpoints.deliveries.branchShippers(branchId)),
  });
}

export function canAssignDeliveryStatus(status: unknown) {
  return status === 'PENDING' || status === 'ASSIGNED' || status === 'FAILED';
}
