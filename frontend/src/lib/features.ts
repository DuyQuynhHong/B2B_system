import type { Action, Feature, Field, Role } from './types';
import {
  choice,
  customer,
  date,
  money,
  note,
  priceFields,
  product,
  quantity,
  reason,
  reference,
  text,
} from './fields';

export const allRoles: readonly Role[] = [
  'ADMIN',
  'MANAGER',
  'SALES',
  'PURCHASING',
  'WAREHOUSE',
  'DELIVERY',
  'ACCOUNTANT',
];

export const managers: readonly Role[] = ['MANAGER', 'ADMIN'];

export const sales: readonly Role[] = ['SALES', 'MANAGER'];
const salesRead: readonly Role[] = [...sales, 'ADMIN'];
const warehouseRead: readonly Role[] = ['WAREHOUSE', 'MANAGER', 'ADMIN'];
const procurement: readonly Role[] = ['PURCHASING', 'MANAGER', 'ADMIN'];
const stockRead: readonly Role[] = ['SALES', 'WAREHOUSE', 'PURCHASING', 'MANAGER', 'ADMIN'];
const crm: readonly Role[] = ['SALES', 'MANAGER', 'ADMIN'];
const invoiceRead: readonly Role[] = ['ACCOUNTANT', 'SALES', 'MANAGER', 'ADMIN'];
const status = (options: readonly string[], roles: readonly Role[] = managers): Action => ({
  key: 'status',
  label: 'Đổi trạng thái',
  method: 'PATCH',
  roles,
  fields: [choice('status', 'Trạng thái mới', options)],
});
const cancel = (roles: readonly Role[], states: readonly string[]): Action => ({
  key: 'cancel',
  label: 'Hủy chứng từ',
  roles,
  states,
  fields: [reason],
  destructive: true,
});
const action = (
  key: string,
  label: string,
  roles: readonly Role[],
  states: readonly string[],
  fields: Field[] = [],
): Action => ({ key, label, roles, states, fields });
const documentDates = [date('fromDate', 'Từ ngày', false), date('toDate', 'Đến ngày', false)];
const active = ['ACTIVE', 'INACTIVE'];
const customerForm = [
  { ...text('code', 'Mã khách hàng', true, 30), createOnly: true },
  text('name', 'Tên khách hàng'),
  { ...text('taxCode', 'Mã số thuế', false, 30), nullable: true },
  { key: 'email', label: 'Email', kind: 'email' as const, nullable: true, max: 255 },
  { ...text('phone', 'Điện thoại', false, 20), nullable: true },
  reference('customerGroupId', 'Nhóm khách hàng', 'customer-groups', false),
];
const saleStates = [
  'DRAFT',
  'CONFIRMED',
  'PROCESSING',
  'PARTIALLY_DELIVERED',
  'DELIVERED',
  'COMPLETED',
  'CANCELLED',
];
const receiptItems = [
  {
    ...reference('importOrderItemId', 'Dòng đơn nhập'),
    fromItems: 'import-orders',
    dependsOn: 'importOrderId',
  },
  quantity(),
  note(),
];
const deliveryItems = [
  {
    ...reference('saleOrderItemId', 'Dòng đơn bán'),
    fromItems: 'sales-orders',
    dependsOn: 'salesOrderId',
  },
  quantity(),
];
const returnItems = [
  ...deliveryItems,
  choice('condition', 'Tình trạng hàng', ['RESALABLE', 'DAMAGED', 'DEFECTIVE', 'OTHER']),
  note('note', 'Ghi chú', 2000),
];
const deliveryForm = {
  fields: [
    {
      ...reference('salesOrderId', 'Đơn bán nguồn', 'sales-orders'),
      localOnly: true,
      createOnly: true,
    },
    {
      ...reference('shippingAddressId', 'Địa chỉ giao', 'addresses', false),
      nullable: false,
      dependsOn: 'customerId',
      hint: 'Bỏ trống để dùng địa chỉ của đơn bán.',
    },
    date('deliveryDate', 'Ngày dự kiến giao', false),
    {
      ...reference('assignedTo', 'Nhân viên giao', 'users', false),
      hint: 'Chỉ chọn nhân viên DELIVERY đang hoạt động. Nếu không có quyền xem nhân viên, quản lý cần cung cấp UUID.',
    },
    note(),
  ],
  items: deliveryItems,
};
const invoiceForm = {
  fields: [
    {
      ...reference('deliveryId', 'Đợt giao thành công nguồn', 'deliveries'),
      localOnly: true,
      createOnly: true,
      hint: 'Kế toán chưa có quyền tra cứu đợt giao: nhờ quản lý cung cấp UUID.',
    },
    date('invoiceDate', 'Ngày hóa đơn'),
    date('dueDate', 'Hạn thanh toán'),
  ],
};

export const features: Feature[] = [
  {
    key: 'pricing-resolve',
    title: 'Kiểm tra giá áp dụng',
    singular: 'kiểm tra giá',
    group: 'Hàng hóa & giá',
    endpoint: 'pricing/resolve',
    roles: salesRead,
    columns: [
      'productId',
      'quantity',
      'basePrice',
      'appliedPrice',
      'discountAmount',
      'finalUnitPrice',
    ],
    tool: true,
    form: { fields: [customer], items: [product, quantity()] },
    help: 'Tính thử giá cho khách và số lượng hiện tại, không tạo chứng từ.',
  },
  {
    key: 'check-availability',
    title: 'Kiểm tra đủ hàng',
    singular: 'kiểm tra tồn',
    group: 'Kho',
    endpoint: 'inventory/check-availability',
    roles: salesRead,
    columns: [
      'productId',
      'requestedQuantity',
      'availableQuantity',
      'shortageQuantity',
      'sufficient',
    ],
    tool: true,
    form: { fields: [], items: [product, quantity()] },
    help: 'Chỉ kiểm tra tồn khả dụng, không giữ hàng hoặc thay đổi tồn.',
  },
  {
    key: 'roles',
    title: 'Vai trò hệ thống',
    singular: 'vai trò',
    group: 'Quản trị',
    endpoint: 'roles',
    roles: ['ADMIN'],
    columns: ['role'],
    report: true,
    help: 'Vai trò là danh sách cố định của backend, không tạo hoặc sửa tùy ý.',
  },
  {
    key: 'sales-orders',
    title: 'Đơn bán hàng',
    singular: 'đơn bán',
    group: 'Bán hàng',
    endpoint: 'sales-orders',
    roles: ['SALES', 'WAREHOUSE', 'ACCOUNTANT', 'MANAGER', 'ADMIN'],
    columns: ['code', 'customerId', 'orderDate', 'status', 'totalAmount'],
    keyword: true,
    detail: true,
    filters: [
      choice('status', 'Trạng thái', saleStates, false),
      choice('paymentStatus', 'Thanh toán', ['UNPAID', 'PARTIALLY_PAID', 'PAID', 'OVERDUE'], false),
      reference('customerId', 'Khách hàng', 'customers', false),
      ...documentDates,
    ],
    createRoles: sales,
    editRoles: sales,
    editStates: ['DRAFT'],
    form: {
      fields: [
        customer,
        reference('requestId', 'Yêu cầu khách', 'sale-requests', false),
        reference('quotationId', 'Báo giá đã chấp nhận', 'quotations', false),
        { ...reference('shippingAddressId', 'Địa chỉ giao', 'addresses'), dependsOn: 'customerId' },
        date('orderDate', 'Ngày đặt'),
        date('paymentDueDate', 'Hạn thanh toán', false),
        note(),
      ],
      items: [...priceFields, money('unitPrice', 'Đơn giá (để trống: giá hệ thống)', false)],
      itemsOptional: true,
    },
    actions: [
      action(
        'confirm',
        'Xác nhận đơn',
        sales,
        ['DRAFT'],
        [choice('reservationStrategy', 'Cách giữ hàng', ['FULL_ONLY', 'PARTIAL'])],
      ),
      action(
        'allocate-stock',
        'Bổ sung giữ hàng',
        ['SALES', 'WAREHOUSE', 'MANAGER'],
        ['CONFIRMED', 'PROCESSING', 'PARTIALLY_DELIVERED'],
      ),
      cancel(sales, ['DRAFT', 'CONFIRMED', 'PROCESSING']),
      action('complete', 'Hoàn tất đơn', sales, ['DELIVERED']),
    ],
    help: 'Đơn xác nhận có thể còn thiếu hàng. Đã xuất kho chưa đồng nghĩa giao thành công.',
  },
  {
    key: 'sale-requests',
    title: 'Yêu cầu mua của khách',
    singular: 'yêu cầu khách',
    group: 'Bán hàng',
    endpoint: 'sale-requests',
    roles: salesRead,
    columns: ['code', 'requestedByContact.name', 'requestedDate', 'status'],
    keyword: true,
    detail: true,
    filters: [
      choice(
        'status',
        'Trạng thái',
        ['DRAFT', 'SUBMITTED', 'QUOTED', 'APPROVED', 'REJECTED', 'CANCELLED'],
        false,
      ),
      reference('customerId', 'Khách hàng', 'customers', false),
      ...documentDates,
    ],
    createRoles: salesRead,
    editRoles: salesRead,
    editStates: ['DRAFT'],
    form: {
      fields: [
        { ...customer, localOnly: true },
        {
          ...reference('requestedByContactId', 'Người liên hệ', 'contacts'),
          dependsOn: 'customerId',
        },
        date('requestedDate', 'Ngày yêu cầu'),
        note(),
      ],
      items: [product, quantity(), note()],
    },
    actions: [
      action('submit', 'Gửi yêu cầu', ['SALES'], ['DRAFT']),
      action('approve', 'Chấp thuận', sales, ['SUBMITTED', 'QUOTED']),
      action('reject', 'Từ chối', sales, ['SUBMITTED', 'QUOTED'], [reason]),
      cancel(sales, ['DRAFT', 'SUBMITTED', 'QUOTED', 'APPROVED']),
    ],
  },
  {
    key: 'quotations',
    title: 'Báo giá',
    singular: 'báo giá',
    group: 'Bán hàng',
    endpoint: 'quotations',
    roles: salesRead,
    columns: ['code', 'customerId', 'validUntil', 'status', 'totalAmount'],
    detail: true,
    filters: [
      choice(
        'status',
        'Trạng thái',
        ['DRAFT', 'SENT', 'ACCEPTED', 'REJECTED', 'EXPIRED', 'CANCELLED'],
        false,
      ),
      reference('customerId', 'Khách hàng', 'customers', false),
      date('validOn', 'Có hiệu lực ngày', false),
    ],
    createRoles: sales,
    editRoles: sales,
    editStates: ['DRAFT'],
    form: {
      fields: [
        { ...customer, createOnly: true },
        {
          ...reference('saleRequestId', 'Yêu cầu khách', 'sale-requests', false),
          createOnly: true,
        },
        date('validFrom', 'Hiệu lực từ'),
        date('validUntil', 'Hiệu lực đến'),
        note(),
      ],
      items: priceFields,
    },
    actions: [
      action('send', 'Ghi nhận đã gửi', sales, ['DRAFT']),
      action('accept', 'Khách chấp nhận', sales, ['SENT']),
      action('reject', 'Khách từ chối', sales, ['SENT'], [reason]),
      cancel(sales, ['DRAFT', 'SENT']),
    ],
    help: 'Giá do backend tính. Ghi nhận đã gửi không gửi email tự động.',
  },
  {
    key: 'customers',
    title: 'Khách hàng',
    singular: 'khách hàng',
    group: 'Đối tác',
    endpoint: 'customers',
    roles: [...crm, 'ACCOUNTANT'],
    columns: ['code', 'name', 'customerGroup.name', 'phone', 'status'],
    keyword: true,
    detail: true,
    filters: [
      choice('status', 'Trạng thái', active, false),
      reference('customerGroupId', 'Nhóm khách', 'customer-groups', false),
    ],
    createRoles: crm,
    editRoles: crm,
    form: { fields: customerForm },
    actions: [status(active)],
  },
  {
    key: 'customer-groups',
    title: 'Nhóm khách hàng',
    singular: 'nhóm khách',
    group: 'Đối tác',
    endpoint: 'customer-groups',
    roles: crm,
    columns: ['name', 'description'],
    keyword: true,
    createRoles: crm,
    editRoles: crm,
    form: { fields: [text('name', 'Tên nhóm', true, 100), note('description', 'Mô tả')] },
  },
  {
    key: 'positions',
    title: 'Chức vụ liên hệ',
    singular: 'chức vụ',
    group: 'Đối tác',
    endpoint: 'positions',
    roles: allRoles,
    columns: ['name'],
    keyword: true,
    createRoles: crm,
    editRoles: crm,
    form: { fields: [text('name', 'Chức vụ', true, 100)] },
  },
  {
    key: 'contacts',
    title: 'Người liên hệ',
    singular: 'liên hệ',
    group: 'Đối tác',
    endpoint: 'customers/{customerId}/contacts',
    roles: crm,
    columns: ['name', 'phone', 'email', 'position.name', 'isPrimary'],
    createRoles: crm,
    editRoles: crm,
    form: {
      fields: [
        text('name', 'Họ tên', true, 120),
        { ...text('phone', 'Điện thoại', false, 20), nullable: true },
        { key: 'email', label: 'Email', kind: 'email', nullable: true, max: 255 },
        reference('positionId', 'Chức vụ', 'positions', false),
        { key: 'isPrimary', label: 'Liên hệ chính', kind: 'boolean' },
      ],
    },
    actions: [
      {
        key: 'delete',
        label: 'Xóa liên hệ',
        roles: crm,
        method: 'DELETE',
        path: '{endpoint}/{id}',
        destructive: true,
      },
    ],
  },
  {
    key: 'addresses',
    title: 'Địa chỉ giao hàng',
    singular: 'địa chỉ',
    group: 'Đối tác',
    endpoint: 'customers/{customerId}/addresses',
    roles: crm,
    columns: ['address', 'province', 'district', 'ward', 'isDefault'],
    createRoles: crm,
    editRoles: crm,
    form: {
      fields: [
        text('address', 'Địa chỉ', true, 4000),
        ...['province', 'district', 'ward'].map((key) => ({
          ...text(
            key,
            { province: 'Tỉnh / thành phố', district: 'Quận / huyện', ward: 'Phường / xã' }[key] ??
              key,
            false,
            100,
          ),
          nullable: true,
        })),
        { key: 'isDefault', label: 'Địa chỉ mặc định', kind: 'boolean' },
      ],
    },
    actions: [
      {
        key: 'delete',
        label: 'Xóa địa chỉ',
        roles: crm,
        method: 'DELETE',
        path: '{endpoint}/{id}',
        destructive: true,
      },
    ],
  },
  {
    key: 'products',
    title: 'Sản phẩm',
    singular: 'sản phẩm',
    group: 'Hàng hóa & giá',
    endpoint: 'products',
    roles: allRoles,
    columns: ['code', 'name', 'category.name', 'unit', 'basePrice', 'status'],
    keyword: true,
    detail: true,
    filters: [
      choice('status', 'Trạng thái', active, false),
      reference('categoryId', 'Danh mục', 'product-categories', false),
    ],
    createRoles: managers,
    editRoles: managers,
    form: {
      fields: [
        { ...text('code', 'Mã sản phẩm', true, 30), createOnly: true },
        text('name', 'Tên sản phẩm'),
        reference('categoryId', 'Danh mục', 'product-categories'),
        text('unit', 'Đơn vị tính', true, 32),
        money('basePrice', 'Giá cơ sở'),
        note('description', 'Mô tả'),
      ],
    },
    actions: [status(active)],
  },
  {
    key: 'product-categories',
    title: 'Danh mục sản phẩm',
    singular: 'danh mục',
    group: 'Hàng hóa & giá',
    endpoint: 'product-categories',
    roles: allRoles,
    columns: ['name', 'description', 'status'],
    keyword: true,
    filters: [choice('status', 'Trạng thái', active, false)],
    createRoles: managers,
    editRoles: managers,
    form: { fields: [text('name', 'Tên danh mục', true, 120), note('description', 'Mô tả')] },
    actions: [status(active)],
  },
  {
    key: 'price-lists',
    title: 'Bảng giá',
    singular: 'bảng giá',
    group: 'Hàng hóa & giá',
    endpoint: 'price-lists',
    roles: salesRead,
    columns: ['name', 'startDate', 'endDate', 'status'],
    keyword: true,
    detail: true,
    filters: [
      choice('status', 'Trạng thái', ['DRAFT', 'ACTIVE', 'INACTIVE', 'EXPIRED'], false),
      date('activeOn', 'Có hiệu lực ngày', false),
    ],
    createRoles: salesRead,
    editRoles: salesRead,
    form: {
      fields: [
        text('name', 'Tên bảng giá', true, 150),
        date('startDate', 'Ngày bắt đầu'),
        date('endDate', 'Ngày kết thúc', false),
        reference('customerId', 'Khách cụ thể', 'customers', false),
        reference('customerGroupId', 'Hoặc nhóm khách', 'customer-groups', false),
      ],
      items: [
        product,
        money('price', 'Giá bán'),
        { ...quantity('minQuantity', 'Số lượng tối thiểu'), initial: '1' },
      ],
      editItems: false,
    },
    actions: [
      status(['DRAFT', 'ACTIVE', 'INACTIVE', 'EXPIRED']),
      {
        key: 'items',
        label: 'Thay các dòng giá',
        roles: salesRead,
        method: 'PUT',
        form: {
          fields: [],
          items: [
            product,
            money('price', 'Giá bán'),
            { ...quantity('minQuantity', 'Số lượng tối thiểu'), initial: '1' },
          ],
        },
      },
    ],
  },
  {
    key: 'discount-policies',
    title: 'Chính sách chiết khấu',
    singular: 'chính sách',
    group: 'Hàng hóa & giá',
    endpoint: 'discount-policies',
    roles: salesRead,
    columns: ['name', 'discountType', 'discountValue', 'startDate', 'status'],
    keyword: true,
    detail: true,
    filters: [
      choice('status', 'Trạng thái', ['DRAFT', 'ACTIVE', 'INACTIVE', 'EXPIRED'], false),
      date('activeOn', 'Có hiệu lực ngày', false),
    ],
    createRoles: salesRead,
    editRoles: salesRead,
    form: {
      fields: [
        text('name', 'Tên chính sách', true, 150),
        choice('discountType', 'Loại chiết khấu', ['PERCENTAGE', 'FIXED_AMOUNT']),
        money('discountValue', 'Giá trị chiết khấu'),
        date('startDate', 'Ngày bắt đầu'),
        date('endDate', 'Ngày kết thúc', false),
        { ...quantity('minQuantity', 'Từ số lượng'), required: false, nullable: true },
        { ...quantity('maxQuantity', 'Đến số lượng'), required: false, nullable: true },
        reference('customerGroupId', 'Nhóm khách', 'customer-groups', false),
        reference('productId', 'Sản phẩm', 'products', false),
      ],
    },
    actions: [status(['DRAFT', 'ACTIVE', 'INACTIVE', 'EXPIRED'])],
  },
  {
    key: 'suppliers',
    title: 'Nhà cung cấp',
    singular: 'nhà cung cấp',
    group: 'Mua hàng',
    endpoint: 'suppliers',
    roles: procurement,
    columns: ['code', 'name', 'phone', 'email', 'status'],
    keyword: true,
    detail: true,
    filters: [choice('status', 'Trạng thái', active, false)],
    createRoles: procurement,
    editRoles: procurement,
    form: {
      fields: [
        { ...text('code', 'Mã nhà cung cấp', true, 30), createOnly: true },
        text('name', 'Tên nhà cung cấp'),
        { ...text('taxCode', 'Mã số thuế', false, 30), nullable: true },
        { key: 'email', label: 'Email', kind: 'email', nullable: true, max: 255 },
        { ...text('phone', 'Điện thoại', false, 20), nullable: true },
        { ...text('address', 'Địa chỉ', false, 4000), nullable: true },
      ],
    },
    actions: [status(active)],
  },
  {
    key: 'import-orders',
    title: 'Đơn nhập hàng',
    singular: 'đơn nhập',
    group: 'Mua hàng',
    endpoint: 'import-orders',
    roles: [...procurement, 'WAREHOUSE'],
    columns: ['code', 'supplierId', 'orderDate', 'status', 'totalAmount'],
    keyword: true,
    detail: true,
    filters: [
      choice(
        'status',
        'Trạng thái',
        ['DRAFT', 'SUBMITTED', 'APPROVED', 'PARTIALLY_RECEIVED', 'RECEIVED', 'CANCELLED'],
        false,
      ),
      reference('supplierId', 'Nhà cung cấp', 'suppliers', false),
      ...documentDates,
    ],
    createRoles: procurement,
    editRoles: procurement,
    editStates: ['DRAFT'],
    form: {
      fields: [
        reference('supplierId', 'Nhà cung cấp', 'suppliers'),
        date('orderDate', 'Ngày đặt'),
        date('expectedDate', 'Ngày dự kiến nhận', false),
        note(),
      ],
      items: [product, quantity(), money('unitPrice', 'Đơn giá nhập')],
    },
    actions: [
      action('submit', 'Gửi duyệt', ['PURCHASING'], ['DRAFT']),
      action('approve', 'Phê duyệt', ['MANAGER'], ['SUBMITTED']),
      cancel(['PURCHASING', 'MANAGER'], ['DRAFT', 'SUBMITTED', 'APPROVED']),
    ],
  },
  {
    key: 'product-receipts',
    title: 'Phiếu nhập kho',
    singular: 'phiếu nhập',
    group: 'Mua hàng',
    endpoint: 'product-receipts',
    roles: [...procurement, 'WAREHOUSE'],
    columns: ['code', 'importOrderId', 'receivedDate', 'status'],
    keyword: true,
    detail: true,
    filters: [
      choice('status', 'Trạng thái', ['DRAFT', 'POSTED', 'CANCELLED'], false),
      reference('importOrderId', 'Đơn nhập', 'import-orders', false),
      ...documentDates,
    ],
    createRoles: ['WAREHOUSE'],
    editRoles: ['WAREHOUSE'],
    editStates: ['DRAFT'],
    form: {
      fields: [
        reference('importOrderId', 'Đơn nhập', 'import-orders'),
        date('receivedDate', 'Ngày nhận'),
        note(),
      ],
      items: receiptItems,
    },
    actions: [
      action('post', 'Ghi sổ nhập kho', ['WAREHOUSE'], ['DRAFT']),
      cancel(['WAREHOUSE', 'MANAGER'], ['DRAFT']),
    ],
  },
  {
    key: 'inventory',
    title: 'Tồn kho',
    singular: 'tồn kho',
    group: 'Kho',
    endpoint: 'inventory',
    roles: stockRead,
    columns: ['product.code', 'product.name', 'quantity', 'reservedQuantity', 'availableQuantity'],
    keyword: true,
    detail: true,
    filters: [
      reference('categoryId', 'Danh mục', 'product-categories', false),
      choice('lowStock', 'Cảnh báo tồn', ['true', 'false'], false),
    ],
    help: 'Khả dụng = tồn thực tế − đang giữ. Cảnh báo tồn hiện là khả dụng ≤ 0; chưa có ngưỡng đặt lại.',
  },
  {
    key: 'inventory-transactions',
    title: 'Biến động tồn kho',
    singular: 'biến động',
    group: 'Kho',
    endpoint: 'inventory-transactions',
    roles: warehouseRead,
    columns: ['productId', 'type', 'quantity', 'referenceType', 'createdAt'],
    filters: [
      reference('productId', 'Sản phẩm', 'products', false),
      choice(
        'type',
        'Loại biến động',
        [
          'RECEIPT',
          'DELIVERY',
          'CUSTOMER_RETURN',
          'SUPPLIER_RETURN',
          'ADJUSTMENT_IN',
          'ADJUSTMENT_OUT',
          'RESERVATION',
          'RELEASE',
        ],
        false,
      ),
      date('from', 'Từ ngày (UTC)', false),
      date('to', 'Đến ngày (UTC)', false),
    ],
  },
  {
    key: 'stock-reservations',
    title: 'Giữ hàng',
    singular: 'lượt giữ hàng',
    group: 'Kho',
    endpoint: 'stock-reservations',
    roles: ['SALES', 'WAREHOUSE', 'MANAGER', 'ADMIN'],
    columns: ['saleOrderItemId', 'quantity', 'status', 'createdAt'],
    detail: true,
    filters: [
      reference('salesOrderId', 'Đơn bán', 'sales-orders', false),
      choice(
        'status',
        'Trạng thái',
        ['ACTIVE', 'RELEASED', 'CONSUMED', 'EXPIRED', 'CANCELLED'],
        false,
      ),
    ],
    actions: [
      action(
        'release',
        'Giải phóng giữ hàng',
        ['SALES', 'WAREHOUSE', 'MANAGER'],
        ['ACTIVE'],
        [reason],
      ),
    ],
    help: 'Giữ hàng được tạo khi xác nhận/phân bổ đơn bán; không tạo trực tiếp.',
  },
  {
    key: 'stock-adjustments',
    title: 'Kiểm kê & điều chỉnh',
    singular: 'phiếu kiểm kê',
    group: 'Kho',
    endpoint: 'stock-adjustments',
    roles: warehouseRead,
    columns: ['code', 'reason', 'status', 'createdAt'],
    keyword: true,
    detail: true,
    filters: [
      choice(
        'status',
        'Trạng thái',
        ['DRAFT', 'PENDING_APPROVAL', 'APPROVED', 'POSTED', 'REJECTED', 'CANCELLED'],
        false,
      ),
      date('from', 'Từ ngày', false),
      date('to', 'Đến ngày', false),
    ],
    createRoles: ['WAREHOUSE'],
    editRoles: ['WAREHOUSE'],
    editStates: ['DRAFT'],
    form: {
      fields: [{ ...reason, max: 2000 }],
      items: [product, money('actualQuantity', 'Số lượng thực đếm')],
    },
    actions: [
      action('submit-approval', 'Gửi phê duyệt', ['WAREHOUSE'], ['DRAFT']),
      action('post', 'Ghi sổ điều chỉnh', ['WAREHOUSE', 'MANAGER'], ['APPROVED']),
      cancel(['WAREHOUSE', 'MANAGER'], ['DRAFT', 'PENDING_APPROVAL', 'APPROVED', 'REJECTED']),
    ],
  },
  {
    key: 'deliveries',
    title: 'Giao hàng',
    singular: 'đợt giao',
    group: 'Giao hàng',
    endpoint: 'deliveries',
    roles: ['SALES', 'WAREHOUSE', 'DELIVERY', 'MANAGER', 'ADMIN'],
    columns: ['code', 'salesOrderId', 'deliveryDate', 'status', 'assignedTo'],
    keyword: true,
    detail: true,
    filters: [
      choice(
        'status',
        'Trạng thái',
        ['PENDING', 'PREPARING', 'SHIPPED', 'DELIVERED', 'FAILED', 'CANCELLED'],
        false,
      ),
      reference('salesOrderId', 'Đơn bán', 'sales-orders', false),
      ...documentDates,
    ],
    createRoles: ['WAREHOUSE', 'SALES', 'MANAGER'],
    editRoles: ['WAREHOUSE', 'SALES', 'MANAGER'],
    editStates: ['PENDING'],
    form: deliveryForm,
    actions: [
      action('prepare', 'Chuẩn bị hàng', ['WAREHOUSE'], ['PENDING']),
      action('ship', 'Xuất kho giao hàng', ['WAREHOUSE'], ['PREPARING']),
      action(
        'deliver',
        'Giao thành công',
        ['DELIVERY', 'WAREHOUSE'],
        ['SHIPPED'],
        [
          text('receivedBy', 'Người nhận', true, 120),
          { key: 'deliveredAt', label: 'Thời điểm giao (ISO, có múi giờ)', kind: 'timestamp' },
          { ...note(), nullable: false },
        ],
      ),
      action('fail', 'Giao thất bại', ['DELIVERY', 'WAREHOUSE'], ['SHIPPED'], [reason]),
      cancel(['WAREHOUSE', 'SALES', 'MANAGER'], ['PENDING', 'PREPARING']),
    ],
    help: 'Xuất kho tại SHIPPED. Giao thất bại không tự hoàn tồn.',
  },
  {
    key: 'sale-returns',
    title: 'Trả hàng bán',
    singular: 'yêu cầu trả hàng',
    group: 'Giao hàng',
    endpoint: 'sale-returns',
    roles: ['SALES', 'WAREHOUSE', 'MANAGER', 'ADMIN'],
    columns: ['code', 'salesOrderId', 'reason', 'status', 'createdAt'],
    keyword: true,
    detail: true,
    filters: [
      choice(
        'status',
        'Trạng thái',
        ['REQUESTED', 'APPROVED', 'REJECTED', 'RECEIVED', 'COMPLETED', 'CANCELLED'],
        false,
      ),
      reference('salesOrderId', 'Đơn bán', 'sales-orders', false),
      date('from', 'Từ ngày', false),
      date('to', 'Đến ngày', false),
    ],
    createRoles: sales,
    form: {
      fields: [
        reference('salesOrderId', 'Đơn bán', 'sales-orders'),
        { ...reference('customerId', 'Khách hàng', 'customers', false), localOnly: true },
        {
          ...reference('requestedByContactId', 'Người yêu cầu', 'contacts', false),
          dependsOn: 'customerId',
        },
        { ...reason, max: 2000 },
      ],
      items: returnItems,
    },
    actions: [
      action('submit-approval', 'Gửi phê duyệt', ['SALES'], ['REQUESTED']),
      action('receive', 'Nhận hàng trả', ['WAREHOUSE'], ['APPROVED']),
      action('complete', 'Hoàn tất trả hàng', sales, ['RECEIVED']),
      cancel(sales, ['REQUESTED', 'APPROVED', 'REJECTED']),
    ],
    help: 'Chỉ RESALABLE tăng tồn bán được. Nhận hàng trả không tự hoàn tiền hoặc giảm công nợ.',
  },
  {
    key: 'invoices',
    title: 'Hóa đơn',
    singular: 'hóa đơn',
    group: 'Tài chính',
    endpoint: 'invoices',
    roles: invoiceRead,
    columns: [
      'code',
      'customerId',
      'invoiceDate',
      'dueDate',
      'status',
      'totalAmount',
      'outstandingAmount',
    ],
    detail: true,
    filters: [
      reference('customerId', 'Khách hàng', 'customers', false),
      reference('salesOrderId', 'Đơn bán', 'sales-orders', false),
      choice(
        'status',
        'Trạng thái',
        ['DRAFT', 'ISSUED', 'PARTIALLY_PAID', 'PAID', 'OVERDUE', 'VOID'],
        false,
      ),
      ...documentDates,
    ],
    createRoles: ['ACCOUNTANT', 'MANAGER'],
    editRoles: ['ACCOUNTANT', 'MANAGER'],
    editStates: ['DRAFT'],
    form: invoiceForm,
    actions: [
      action('issue', 'Phát hành', ['ACCOUNTANT', 'MANAGER'], ['DRAFT']),
      {
        ...action(
          'void',
          'Hủy hóa đơn',
          ['ACCOUNTANT', 'MANAGER'],
          ['DRAFT', 'ISSUED', 'OVERDUE', 'PARTIALLY_PAID', 'PAID'],
          [{ ...reason, max: 2000 }],
        ),
        destructive: true,
      },
    ],
    help: 'Lập từ đợt đã giao thành công. Chưa có API ghi nhận thanh toán.',
  },
  {
    key: 'approval-requests',
    title: 'Phê duyệt',
    singular: 'yêu cầu phê duyệt',
    group: 'Phê duyệt',
    endpoint: 'approval-requests',
    roles: allRoles,
    columns: ['type', 'referenceId', 'reason', 'status', 'createdAt'],
    detail: true,
    filters: [
      choice(
        'type',
        'Loại chứng từ',
        ['STOCK_ADJUSTMENT', 'SALE_RETURN', 'DISCOUNT_POLICY', 'SALES_ORDER'],
        false,
      ),
      choice('status', 'Trạng thái', ['PENDING', 'APPROVED', 'REJECTED', 'CANCELLED'], false),
      { key: 'from', label: 'Từ thời điểm (ISO)', kind: 'timestamp' },
      { key: 'to', label: 'Đến thời điểm (ISO)', kind: 'timestamp' },
    ],
    actions: [
      action('approve', 'Phê duyệt', ['MANAGER'], ['PENDING']),
      action('reject', 'Từ chối', ['MANAGER'], ['PENDING'], [{ ...reason, max: 2000 }]),
      {
        ...action(
          'cancel',
          'Rút yêu cầu',
          ['SALES', 'PURCHASING', 'WAREHOUSE', 'DELIVERY', 'ACCOUNTANT', 'MANAGER'],
          ['PENDING'],
        ),
        ownOnly: true,
      },
    ],
    help: 'Chỉ MANAGER duyệt. Người dùng khác chỉ xem yêu cầu do mình gửi.',
  },
  {
    key: 'users',
    title: 'Người dùng',
    singular: 'người dùng',
    group: 'Quản trị',
    endpoint: 'users',
    roles: managers,
    columns: ['username', 'fullName', 'email', 'role', 'status'],
    keyword: true,
    detail: true,
    filters: [
      choice('role', 'Vai trò', allRoles, false),
      choice('status', 'Trạng thái', ['ACTIVE', 'INACTIVE', 'LOCKED'], false),
    ],
    createRoles: ['ADMIN'],
    editRoles: ['ADMIN'],
    form: {
      fields: [
        { ...text('username', 'Tên đăng nhập', true, 50), createOnly: true },
        { key: 'password', label: 'Mật khẩu', kind: 'password', required: true, createOnly: true },
        text('fullName', 'Họ tên', true, 120),
        { key: 'email', label: 'Email', kind: 'email', required: true, max: 255 },
        { ...text('phone', 'Điện thoại', false, 20), nullable: true },
        choice('role', 'Vai trò', allRoles),
      ],
    },
    actions: [status(['ACTIVE', 'INACTIVE', 'LOCKED'], ['ADMIN'])],
  },
  {
    key: 'warehouse',
    title: 'Kho mặc định',
    singular: 'kho',
    group: 'Quản trị',
    endpoint: 'warehouse',
    roles: allRoles,
    columns: ['code', 'name', 'address', 'status'],
    singleton: true,
    editRoles: managers,
    form: {
      fields: [
        text('code', 'Mã kho', true, 30),
        text('name', 'Tên kho', true, 150),
        text('address', 'Địa chỉ', true, 4000),
        choice('status', 'Trạng thái', active),
      ],
    },
    help: 'V1 dùng một kho mặc định. Không tạo hoặc xóa kho từ giao diện.',
  },
  {
    key: 'dashboard',
    title: 'Tổng quan',
    singular: 'tổng quan',
    group: 'Báo cáo',
    endpoint: 'dashboard/overview',
    roles: managers,
    columns: [],
    singleton: true,
    report: true,
    filters: documentDates,
    help: 'Khoảng ngày chỉ áp dụng đơn bán. Công nợ, tồn và chứng từ chờ là số liệu hiện tại.',
  },
  {
    key: 'reports-sales',
    title: 'Báo cáo bán hàng',
    singular: 'báo cáo',
    group: 'Báo cáo',
    endpoint: 'reports/sales',
    roles: managers,
    columns: ['period', 'orderCount', 'amount'],
    report: true,
    filters: [
      { ...date('fromDate', 'Từ ngày'), initial: 'month-start' },
      { ...date('toDate', 'Đến ngày'), initial: 'today' },
      reference('customerId', 'Khách hàng', 'customers', false),
      reference('productId', 'Sản phẩm', 'products', false),
      { ...choice('groupBy', 'Nhóm theo', ['day', 'month']), initial: 'day' },
    ],
    help: 'Giá trị đơn bán đã xác nhận; không phải tiền đã thu.',
  },
  {
    key: 'reports-purchases',
    title: 'Báo cáo mua hàng',
    singular: 'báo cáo',
    group: 'Báo cáo',
    endpoint: 'reports/purchases',
    roles: managers,
    columns: [],
    report: true,
    filters: [
      { ...date('fromDate', 'Từ ngày'), initial: 'month-start' },
      { ...date('toDate', 'Đến ngày'), initial: 'today' },
      reference('supplierId', 'Nhà cung cấp', 'suppliers', false),
      reference('productId', 'Sản phẩm', 'products', false),
    ],
  },
  {
    key: 'reports-inventory',
    title: 'Báo cáo tồn kho',
    singular: 'báo cáo',
    group: 'Báo cáo',
    endpoint: 'reports/inventory',
    roles: warehouseRead,
    columns: ['product.name', 'quantity', 'reservedQuantity', 'availableQuantity'],
    report: true,
    filters: [
      reference('categoryId', 'Danh mục', 'product-categories', false),
      choice('lowStock', 'Hết khả dụng', ['true', 'false'], false),
    ],
  },
  {
    key: 'reports-receivables',
    title: 'Báo cáo công nợ',
    singular: 'báo cáo',
    group: 'Báo cáo',
    endpoint: 'reports/receivables',
    roles: ['ACCOUNTANT', 'MANAGER', 'ADMIN'],
    columns: ['customerName', 'outstandingAmount', 'overdueAmount'],
    report: true,
    filters: [
      reference('customerId', 'Khách hàng', 'customers', false),
      date('asOfDate', 'Đến ngày', false),
      choice('overdueOnly', 'Chỉ quá hạn', ['true', 'false'], false),
    ],
    help: 'Chỉ tính hóa đơn đã phát hành. Trạng thái hóa đơn/thanh toán là trạng thái hiện tại; không tái dựng sổ kế toán lịch sử bất biến.',
  },
];

for (const feature of features) {
  for (const field of feature.form?.fields ?? []) {
    if (field.key === 'phone' && ['users', 'customers', 'contacts'].includes(feature.key)) {
      field.validation = 'vn-phone';
    }

    if (field.key === 'fullName') {
      field.min = 2;
    }

    if (field.key === 'discountValue') {
      field.validation = 'pricing-money';
    }
  }

  if (feature.key === 'price-lists') {
    for (const field of feature.form?.items ?? []) {
      if (field.key === 'price') {
        field.validation = 'pricing-money';
      }
    }

    for (const action of feature.actions ?? []) {
      for (const field of action.form?.items ?? []) {
        if (field.key === 'price') {
          field.validation = 'pricing-money';
        }
      }
    }
  }
}

export function getFeature(key: string): Feature | undefined {
  return features.find((feature) => feature.key === key);
}

export function allowed(roles: readonly Role[] | undefined, role: Role): boolean {
  return roles?.includes(role) ?? false;
}

export function createEndpoint(
  feature: Feature,
  values: Record<string, string>,
  endpoint: string,
): string {
  if (feature.key === 'deliveries') {
    return `sales-orders/${encodeURIComponent(values.salesOrderId ?? '')}/deliveries`;
  }

  if (feature.key === 'invoices') {
    return `deliveries/${encodeURIComponent(values.deliveryId ?? '')}/invoices`;
  }

  return endpoint;
}
