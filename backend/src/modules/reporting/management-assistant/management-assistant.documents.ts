export const documentSources = {
  orders: {
    model: 'Order',
    permission: 'orders.read',
    title: 'Đơn hàng',
    href: '/sales/orders',
    noun: 'đơn bán',
    statuses: {
      DRAFT: 'Nháp',
      CONFIRMED: 'Đã xác nhận',
      PACKING: 'Đang đóng gói',
      READY_TO_DELIVER: 'Chờ giao',
      DELIVERING: 'Đang giao',
      COMPLETED: 'Hoàn thành',
      CANCELLED: 'Đã hủy',
    },
  },
  invoices: {
    model: 'Invoice',
    permission: 'invoices.read',
    title: 'Hóa đơn bán hàng',
    href: '/sales/invoices',
    noun: 'hóa đơn bán hàng',
    statuses: {
      DRAFT: 'Nháp',
      ISSUED: 'Đã phát hành',
      CANCELLED: 'Đã hủy',
    },
  },
  deliveries: {
    model: 'Delivery',
    permission: 'deliveries.read',
    title: 'Giao hàng',
    href: '/fulfillment/deliveries',
    noun: 'vận đơn',
    statuses: {
      PENDING: 'Chờ phân công',
      ASSIGNED: 'Đã phân công',
      DELIVERING: 'Đang giao',
      DELIVERED: 'Đã giao',
      FAILED: 'Giao thất bại',
      CANCELLED: 'Đã hủy',
    },
  },
  returns: {
    model: 'SaleReturn',
    permission: 'returns.read',
    title: 'Trả hàng',
    href: '/order-returns',
    noun: 'phiếu trả hàng',
    statuses: {
      DRAFT: 'Nháp',
      CONFIRMED: 'Đã xác nhận',
      RECEIVED: 'Đã nhận',
      PARTIALLY_REFUNDED: 'Hoàn tiền một phần',
      REFUNDED: 'Đã hoàn tiền',
      COMPLETED: 'Hoàn thành',
      CANCELLED: 'Đã hủy',
    },
  },
  transfers: {
    model: 'StockTransfer',
    permission: 'stock-transfers.read',
    title: 'Chuyển kho',
    href: '/exchange/exports',
    noun: 'phiếu chuyển kho',
    statuses: {
      DRAFT: 'Nháp',
      PREPARING: 'Đang chuẩn bị',
      CONFIRMED: 'Đã xác nhận',
      IN_TRANSIT: 'Đang vận chuyển',
      RECEIVED: 'Đã nhận',
      CANCELLED: 'Đã hủy',
    },
  },
} satisfies Record<
  string,
  {
    model: string;
    permission: string;
    title: string;
    href: string;
    noun: string;
    statuses: Record<string, string>;
  }
>;

export type DocumentIntent = keyof typeof documentSources;

export function isDocumentIntent(intent: string): intent is DocumentIntent {
  return Object.hasOwn(documentSources, intent);
}
