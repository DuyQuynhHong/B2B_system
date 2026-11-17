import Decimal from 'decimal.js';
import { isRecord } from './api/errors';
import type { ApiResponse, DataRow, Field, FormDefinition, FormValues, Option } from './types';

const labels: Record<string, string> = {
  'product.name': 'Sản phẩm',
  'product.code': 'Mã sản phẩm',
  'category.name': 'Danh mục',
  'customerGroup.name': 'Nhóm khách',
  'requestedByContact.name': 'Người liên hệ',
  'position.name': 'Chức vụ',
  code: 'Mã',
  name: 'Tên',
  description: 'Mô tả',
  status: 'Trạng thái',
  id: 'ID',
  customerId: 'Khách hàng',
  supplierId: 'Nhà cung cấp',
  productId: 'Sản phẩm',
  salesOrderId: 'Đơn bán',
  importOrderId: 'Đơn nhập',
  deliveryId: 'Đợt giao',
  quantity: 'Số lượng',
  requestedQuantity: 'Lượng yêu cầu',
  shortageQuantity: 'Lượng thiếu',
  sufficient: 'Đủ hàng',
  appliedPrice: 'Giá áp dụng',
  finalUnitPrice: 'Giá cuối cùng',
  minQuantity: 'Số lượng tối thiểu',
  maxQuantity: 'Số lượng tối đa',
  price: 'Giá bán',
  discountPercent: 'Chiết khấu (%)',
  taxPercent: 'Thuế (%)',
  reservedQuantity: 'Đang giữ',
  availableQuantity: 'Khả dụng',
  orderDate: 'Ngày đặt',
  requestedDate: 'Ngày yêu cầu',
  receivedDate: 'Ngày nhận',
  expectedDate: 'Dự kiến nhận',
  validFrom: 'Hiệu lực từ',
  validUntil: 'Hiệu lực đến',
  invoiceDate: 'Ngày hóa đơn',
  dueDate: 'Hạn thanh toán',
  deliveryDate: 'Ngày giao',
  createdAt: 'Ngày tạo',
  updatedAt: 'Cập nhật',
  totalAmount: 'Tổng tiền',
  subtotal: 'Tiền hàng',
  taxAmount: 'Tiền thuế',
  discountAmount: 'Chiết khấu',
  basePrice: 'Giá cơ sở',
  unitPrice: 'Đơn giá',
  paidAmount: 'Đã thu',
  outstandingAmount: 'Còn nợ',
  overdueAmount: 'Nợ quá hạn',
  invoicedAmount: 'Đã lập hóa đơn',
  unbilledAmount: 'Chưa lập hóa đơn',
  invoiceOutstandingAmount: 'Công nợ hóa đơn',
  deliveredQuantity: 'Đã xuất',
  remainingToDeliver: 'Chưa xuất',
  receivedQuantity: 'Đã nhận',
  remainingQuantity: 'Còn nhận',
  systemQuantity: 'Tồn hệ thống',
  actualQuantity: 'Thực đếm',
  difference: 'Chênh lệch',
  phone: 'Điện thoại',
  email: 'Email',
  taxCode: 'Mã số thuế',
  address: 'Địa chỉ',
  province: 'Tỉnh / thành phố',
  district: 'Quận / huyện',
  ward: 'Phường / xã',
  unit: 'Đơn vị',
  note: 'Ghi chú',
  reason: 'Lý do',
  type: 'Loại',
  role: 'Vai trò',
  username: 'Tên đăng nhập',
  fullName: 'Họ tên',
  isPrimary: 'Liên hệ chính',
  isDefault: 'Mặc định',
  referenceId: 'Chứng từ nguồn',
  referenceType: 'Loại chứng từ',
  requestedBy: 'Người gửi',
  assignedTo: 'Người giao',
  receivedBy: 'Người nhận',
  deliveredAt: 'Giao lúc',
  batchNo: 'Đợt giao',
  paymentStatus: 'Thanh toán',
  paymentDueDate: 'Hạn thanh toán đơn',
  discountType: 'Loại chiết khấu',
  discountValue: 'Mức giảm',
  startDate: 'Bắt đầu',
  endDate: 'Kết thúc',
  period: 'Kỳ',
  amount: 'Giá trị',
  orderCount: 'Số đơn',
  customerName: 'Khách hàng',
  totalOrders: 'Tổng số đơn',
  orderedAmount: 'Giá trị đặt mua',
  totalProducts: 'Số sản phẩm',
  totalQuantity: 'Tổng tồn',
  totalReservedQuantity: 'Tổng đang giữ',
  totalReceivable: 'Tổng công nợ',
  overdueReceivable: 'Công nợ quá hạn',
  salesOrderCount: 'Số đơn bán',
  salesAmount: 'Giá trị đơn bán',
  outstandingReceivable: 'Công nợ hiện tại',
  lowStockProductCount: 'Hết khả dụng',
  pendingApprovals: 'Chờ phê duyệt',
  pendingDeliveries: 'Đợt giao chưa xong',
  issuedAmount: 'Đã phát hành hóa đơn',
  ACTIVE: 'Đang hoạt động',
  INACTIVE: 'Ngừng hoạt động',
  LOCKED: 'Đã khóa',
  DRAFT: 'Nháp',
  SUBMITTED: 'Đã gửi',
  APPROVED: 'Đã duyệt',
  REJECTED: 'Từ chối',
  CANCELLED: 'Đã hủy',
  SENT: 'Đã gửi',
  ACCEPTED: 'Đã chấp nhận',
  EXPIRED: 'Hết hạn',
  QUOTED: 'Đã báo giá',
  CONFIRMED: 'Đã xác nhận',
  PROCESSING: 'Đang xử lý',
  PARTIALLY_DELIVERED: 'Giao một phần',
  DELIVERED: 'Giao thành công',
  COMPLETED: 'Hoàn tất',
  PENDING: 'Đang chờ',
  PREPARING: 'Đang chuẩn bị',
  SHIPPED: 'Đã xuất giao',
  FAILED: 'Thất bại',
  REQUESTED: 'Yêu cầu trả hàng',
  RECEIVED: 'Đã nhận',
  PARTIALLY_RECEIVED: 'Nhận một phần',
  POSTED: 'Đã ghi sổ',
  PENDING_APPROVAL: 'Chờ phê duyệt',
  RELEASED: 'Đã giải phóng',
  CONSUMED: 'Đã sử dụng',
  ISSUED: 'Đã phát hành',
  UNPAID: 'Chưa thu',
  PARTIALLY_PAID: 'Thu một phần',
  PAID: 'Đã thu đủ',
  OVERDUE: 'Quá hạn',
  VOID: 'Đã hủy hóa đơn',
  ADMIN: 'Quản trị',
  MANAGER: 'Quản lý',
  SALES: 'Bán hàng',
  PURCHASING: 'Mua hàng',
  WAREHOUSE: 'Kho',
  DELIVERY: 'Giao hàng',
  ACCOUNTANT: 'Kế toán',
  FULL_ONLY: 'Chỉ xác nhận khi đủ hàng',
  PARTIAL: 'Giữ phần có sẵn, theo dõi phần thiếu',
  RESALABLE: 'Bán lại được',
  DAMAGED: 'Hư hỏng',
  DEFECTIVE: 'Lỗi sản phẩm',
  OTHER: 'Khác',
  PERCENTAGE: 'Phần trăm',
  FIXED_AMOUNT: 'Số tiền cố định',
  true: 'Có',
  false: 'Không',
  day: 'Ngày',
  month: 'Tháng',
  STOCK_ADJUSTMENT: 'Kiểm kê',
  SALE_RETURN: 'Trả hàng',
  SALES_ORDER: 'Đơn bán',
  DISCOUNT_POLICY: 'Chiết khấu',
  RECEIPT: 'Nhập kho',
  CUSTOMER_RETURN: 'Khách trả hàng',
  SUPPLIER_RETURN: 'Trả nhà cung cấp',
  ADJUSTMENT_IN: 'Điều chỉnh tăng',
  ADJUSTMENT_OUT: 'Điều chỉnh giảm',
  RESERVATION: 'Giữ hàng',
  RELEASE: 'Giải phóng',
};

export function mapLabel(value: string): string {
  return labels[value] ?? labels[value.split('.').at(-1) ?? ''] ?? value;
}

export function readPath(row: unknown, path: string): unknown {
  return path
    .split('.')
    .reduce<unknown>((value, key) => (isRecord(value) ? value[key] : undefined), row);
}

export function mapRecord(value: unknown): DataRow {
  return isRecord(value) ? value : {};
}

export function mapRows(value: unknown): DataRow[] {
  return Array.isArray(value) ? value.filter(isRecord) : [];
}

export function mapList(response: ApiResponse<unknown>): {
  rows: DataRow[];
  total: number;
  totalPages: number;
} {
  const data = response.data;
  const record = mapRecord(data);
  const rawRows = Array.isArray(data)
    ? data
    : (record.rows ?? record.items ?? record.customers ?? record.invoices);
  const rows =
    Array.isArray(rawRows) && rawRows.every((entry) => typeof entry === 'string')
      ? rawRows.map((role: string) => ({ role }))
      : mapRows(rawRows);

  return {
    rows,
    total: response.meta?.total ?? rows.length,
    totalPages: response.meta?.totalPages ?? 1,
  };
}

export function mapEntity(row: DataRow, path: string): string {
  const raw = readPath(row, path);

  if (isRecord(raw)) {
    return String(raw.name ?? raw.code ?? raw.id ?? '—');
  }

  if (raw === null || raw === undefined || raw === '') {
    return '—';
  }

  if (typeof raw === 'boolean') {
    return raw ? 'Có' : 'Không';
  }

  if (Array.isArray(raw)) {
    return `${raw.length} dòng`;
  }

  return String(raw);
}

export function mapDecimal(value: unknown, currency = false): string {
  try {
    const exact = new Decimal(String(value))
      .toFixed(currency ? 4 : 3)
      .replace(/\.?0+$/, (match) => (match.startsWith('.') ? '' : match));
    const [integer = '0', fraction] = exact.split('.');
    const grouped = integer.replace(/\B(?=(\d{3})+(?!\d))/g, '.');
    const decimals = fraction?.replace(/0+$/, '');

    return `${grouped}${decimals ? ',' + decimals : ''}${currency ? ' ₫' : ''}`;
  } catch {
    return '—';
  }
}

export function mapDisplay(row: DataRow, key: string): string {
  const value = readPath(row, key);

  if (value === null || value === undefined) {
    return '—';
  }

  if (/(Amount|Price|Receivable)$/.test(key) || ['amount', 'subtotal', 'price'].includes(key)) {
    return mapDecimal(value, true);
  }

  if (/(Quantity|quantity|difference)$/.test(key)) {
    return mapDecimal(value);
  }

  if (/(Date|At)$/.test(key) && typeof value === 'string') {
    const dateValue = new Date(value.length === 10 ? value + 'T00:00:00+07:00' : value);

    return Number.isNaN(dateValue.getTime())
      ? value
      : new Intl.DateTimeFormat('vi-VN', {
          timeZone: 'Asia/Ho_Chi_Minh',
          dateStyle: 'short',
          ...(value.length > 10 ? { timeStyle: 'short' as const } : {}),
        }).format(dateValue);
  }

  return mapLabel(mapEntity(row, key));
}

export function today(): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Ho_Chi_Minh',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date());
}

export function mapInitial(field: Field): string {
  if (field.initial === 'today') {
    return today();
  }

  if (field.initial === 'month-start') {
    return today().slice(0, 7) + '-01';
  }

  return field.initial ?? (field.kind === 'boolean' ? 'false' : '');
}

function mapFieldValue(row: DataRow, field: Field): string {
  const aliases: Record<string, unknown> = {
    productId: readPath(row, 'product.id'),
    categoryId: readPath(row, 'category.id'),
    customerGroupId: readPath(row, 'customerGroup.id'),
    positionId: readPath(row, 'position.id'),
    customerId: readPath(row, 'customer.id') ?? readPath(row, 'requestedByContact.customerId'),
    requestedByContactId: readPath(row, 'requestedByContact.id'),
  };
  const value = row[field.key] ?? aliases[field.key];

  return value === null || value === undefined
    ? mapInitial(field)
    : String(value).slice(0, field.kind === 'date' ? 10 : undefined);
}

export function mapFormDefaults(definition: FormDefinition, row: DataRow = {}): FormValues {
  return {
    values: Object.fromEntries(
      definition.fields.map((field) => [field.key, mapFieldValue(row, field)]),
    ),
    items: mapRows(row.items).map((item) => ({
      values: Object.fromEntries(
        (definition.items ?? []).map((field) => [field.key, mapFieldValue(item, field)]),
      ),
    })),
  };
}

export function mapPayload(
  definition: FormDefinition,
  form: FormValues,
  edit: boolean,
  dirty?: unknown,
): DataRow {
  const dirtyRecord = mapRecord(dirty);
  const fieldDirty = mapRecord(dirtyRecord.values);
  const result: DataRow = {};

  for (const field of definition.fields) {
    if (field.localOnly || (edit && field.createOnly) || (edit && !fieldDirty[field.key])) {
      continue;
    }

    const raw = form.values[field.key] ?? '';
    const value = field.kind === 'password' ? raw : raw.trim();

    if (!value) {
      if (field.nullable && edit) {
        result[field.key] = null;
      }

      continue;
    }

    result[field.key] = field.kind === 'boolean' ? value === 'true' : value;
  }

  if (definition.items && (!edit || (definition.editItems !== false && dirtyRecord.items))) {
    if (form.items.length || !definition.itemsOptional) {
      result.items = form.items.map((item) =>
        mapPayload({ fields: definition.items ?? [] }, { values: item.values, items: [] }, false),
      );
    }
  }

  return result;
}

export function mapOptions(rows: DataRow[], valueKey = 'id'): Option[] {
  return rows.map((row) => ({
    value: mapEntity(row, valueKey),
    label:
      [
        row.code,
        row.name ?? row.fullName ?? readPath(row, 'product.name') ?? row.address ?? row.email,
      ]
        .filter((value) => typeof value === 'string')
        .join(' · ') || mapEntity(row, 'id'),
  }));
}

export function mapEndpoint(template: string, values: Record<string, string>): string {
  return template.replace(/\{(\w+)\}/g, (_match: string, key: string) =>
    encodeURIComponent(values[key] ?? ''),
  );
}

export function mapReferenceName(row: DataRow, key: string, entries: DataRow[]): string {
  const found = entries.find((entry) => entry.id === row[key]);

  return found ? mapEntity(found, 'name') : mapEntity(row, key);
}

export function mapTone(status: unknown): 'neutral' | 'warning' | 'success' | 'danger' {
  if (['FAILED', 'REJECTED', 'LOCKED', 'OVERDUE'].includes(String(status))) {
    return 'danger';
  }

  if (
    ['PAID', 'COMPLETED', 'DELIVERED', 'POSTED', 'RECEIVED', 'APPROVED'].includes(String(status))
  ) {
    return 'success';
  }

  return [
    'PARTIALLY_DELIVERED',
    'PARTIALLY_PAID',
    'PENDING_APPROVAL',
    'PARTIALLY_RECEIVED',
  ].includes(String(status))
    ? 'warning'
    : 'neutral';
}
