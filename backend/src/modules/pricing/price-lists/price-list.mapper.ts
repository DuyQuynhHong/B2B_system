import type { Prisma } from '../../../../generated/prisma/client.js';

export const priceListDetailInclude = {
  price_list_items: {
    include: {
      products: {
        select: { id: true, code: true, name: true, unit: true }
      }
    },
    orderBy: [
      { product_id: 'asc' as const },
      { min_quantity: 'asc' as const }
    ]
  },
} satisfies Prisma.price_listsInclude;

export type PriceListRow = Prisma.price_listsGetPayload<Record<string, never>>;
export type PriceListDetail = Prisma.price_listsGetPayload<{ include: typeof priceListDetailInclude }>;

const isoDate = (date: Date) => date.toISOString().slice(0, 10);

export const toPriceListResponse = (row: PriceListRow) => ({
  id: row.id,
  name: row.name,
  startDate: isoDate(row.start_date),
  endDate: row.end_date ? isoDate(row.end_date) : null,
  status: row.status,
  customerId: row.customer_id,
  customerGroupId: row.customer_group_id,
});

export const toPriceListDetailResponse = (row: PriceListDetail) => ({
  ...toPriceListResponse(row),
  items: row.price_list_items.map(item => ({
    id: item.id,
    product: item.products,
    price: item.price.toFixed(4),
    minQuantity: item.min_quantity.toFixed(3),
  })),
});
