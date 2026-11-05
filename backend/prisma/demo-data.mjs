import { createHash } from 'node:crypto';
import { Prisma } from '../dist/generated/prisma/client.js';

const Decimal = Prisma.Decimal.clone({ precision: 48, rounding: Prisma.Decimal.ROUND_HALF_UP });
const money = (value) => new Decimal(value).toFixed(4);
const sum = (rows, field) =>
  money(rows.reduce((total, row) => total.plus(row[field]), new Decimal(0)));

export const DEMO_DATE = '2026-11-02';

// Stable UUID v4-shaped IDs make a second run detectable without changing user data.
export function demoId(key) {
  const hash = createHash('sha256').update(`b2b-graduation-demo-v1:${key}`).digest('hex');

  return `${hash.slice(0, 8)}-${hash.slice(8, 12)}-4${hash.slice(13, 16)}-a${hash.slice(17, 20)}-${hash.slice(20, 32)}`;
}

export const DEMO_USERS = [
  ['admin', 'ADMIN', 'Nguyễn Minh Quân'],
  ['manager', 'MANAGER', 'Trần Ngọc Anh'],
  ['sales01', 'SALES', 'Lê Hoàng Nam'],
  ['sales02', 'SALES', 'Phạm Thu Hà'],
  ['sales03', 'SALES', 'Võ Gia Huy'],
  ['purchasing01', 'PURCHASING', 'Đặng Thanh Tâm'],
  ['purchasing02', 'PURCHASING', 'Bùi Minh Châu'],
  ['warehouse01', 'WAREHOUSE', 'Ngô Đức Thành'],
  ['warehouse02', 'WAREHOUSE', 'Đỗ Quốc Bảo'],
  ['delivery01', 'DELIVERY', 'Hồ Anh Tuấn'],
  ['accountant01', 'ACCOUNTANT', 'Dương Thảo Vy'],
  ['sales.locked', 'SALES', 'Trịnh Hải Đăng', 'LOCKED'],
  ['sales.inactive', 'SALES', 'Mai Khánh Linh', 'INACTIVE'],
];

const CATALOG = [
  [
    'Giấy và sổ',
    [
      ['Giấy A4 70gsm 500 tờ', 'Ram', 68000],
      ['Giấy A4 80gsm 500 tờ', 'Ram', 82000],
      ['Giấy A3 80gsm 500 tờ', 'Ram', 165000],
      ['Sổ lò xo A5 160 trang', 'Quyển', 28000],
      ['Sổ da A5 200 trang', 'Quyển', 79000],
      ['Giấy ghi chú 76x76mm', 'Tập', 16000],
      ['Giấy phân trang 5 màu', 'Tập', 22000],
      ['Giấy decal A4 100 tờ', 'Tập', 125000],
      ['Sổ họp A4 200 trang', 'Quyển', 52000],
    ],
  ],
  [
    'Bút và dụng cụ viết',
    [
      ['Bút bi xanh 0.5mm hộp 20 cây', 'Hộp', 72000],
      ['Bút bi đen 0.5mm hộp 20 cây', 'Hộp', 72000],
      ['Bút gel xanh hộp 12 cây', 'Hộp', 96000],
      ['Bút chì HB hộp 12 cây', 'Hộp', 42000],
      ['Bút dạ quang bộ 5 màu', 'Bộ', 55000],
      ['Bút lông bảng xanh hộp 10 cây', 'Hộp', 115000],
      ['Bút lông dầu đen hộp 10 cây', 'Hộp', 98000],
      ['Gôm trắng hộp 20 viên', 'Hộp', 60000],
      ['Bút xóa kéo 5mm', 'Cái', 23000],
    ],
  ],
  [
    'Bìa và lưu trữ hồ sơ',
    [
      ['Bìa còng A4 7cm', 'Cái', 48000],
      ['Bìa còng A4 5cm', 'Cái', 45000],
      ['Bìa lá A4 40 trang', 'Cái', 27000],
      ['Bìa nút A4 12 cái', 'Tập', 54000],
      ['Bìa trình ký đôi A4', 'Cái', 38000],
      ['Hộp lưu trữ hồ sơ A4', 'Cái', 62000],
      ['Khay hồ sơ 3 tầng', 'Cái', 185000],
      ['Túi hồ sơ giấy A4 100 cái', 'Tập', 130000],
      ['Bìa phân trang nhựa 10 màu', 'Bộ', 35000],
    ],
  ],
  [
    'Dụng cụ văn phòng',
    [
      ['Máy bấm kim số 10', 'Cái', 65000],
      ['Kim bấm số 10 hộp 20 vỉ', 'Hộp', 48000],
      ['Kẹp giấy 32mm hộp 12 cái', 'Hộp', 18000],
      ['Kẹp bướm 25mm hộp 12 cái', 'Hộp', 22000],
      ['Kéo văn phòng 180mm', 'Cái', 36000],
      ['Dao rọc giấy 18mm', 'Cái', 29000],
      ['Thước nhựa 30cm', 'Cái', 12000],
      ['Bàn cắt giấy A4', 'Cái', 420000],
      ['Máy tính để bàn 12 số', 'Cái', 235000],
    ],
  ],
  [
    'Thiết bị và phụ kiện',
    [
      ['Chuột không dây văn phòng', 'Cái', 185000],
      ['Bàn phím USB tiêu chuẩn', 'Cái', 220000],
      ['Bộ bàn phím chuột không dây', 'Bộ', 495000],
      ['USB 32GB', 'Cái', 125000],
      ['USB 64GB', 'Cái', 185000],
      ['Cáp HDMI 1.5m', 'Sợi', 98000],
      ['Ổ cắm điện 6 lỗ 3m', 'Cái', 245000],
      ['Lót chuột 25x30cm', 'Cái', 45000],
      ['Webcam họp trực tuyến 1080p', 'Cái', 690000],
    ],
  ],
  [
    'Vật tư in ấn',
    [
      ['Mực laser đen tương thích 12A', 'Hộp', 265000],
      ['Mực laser đen tương thích 85A', 'Hộp', 285000],
      ['Mực laser đen tương thích 83A', 'Hộp', 295000],
      ['Mực in phun đen 100ml', 'Chai', 95000],
      ['Mực in phun cyan 100ml', 'Chai', 95000],
      ['Mực in phun magenta 100ml', 'Chai', 95000],
      ['Mực in phun yellow 100ml', 'Chai', 95000],
      ['Giấy ảnh A4 230gsm 50 tờ', 'Tập', 115000],
      ['Ribbon máy in hóa đơn', 'Cuộn', 45000],
    ],
  ],
  [
    'Vệ sinh và pantry',
    [
      ['Khăn giấy hộp 180 tờ', 'Hộp', 26000],
      ['Khăn giấy cuộn 10 cuộn', 'Lốc', 72000],
      ['Nước rửa tay 500ml', 'Chai', 52000],
      ['Nước lau sàn 1 lít', 'Chai', 48000],
      ['Túi rác trung 3 cuộn', 'Lốc', 42000],
      ['Ly giấy 250ml 50 cái', 'Lốc', 38000],
      ['Trà túi lọc 25 gói', 'Hộp', 46000],
      ['Cà phê hòa tan 20 gói', 'Hộp', 68000],
      ['Nước uống 500ml 24 chai', 'Thùng', 98000],
    ],
  ],
  [
    'Đóng gói và vận chuyển',
    [
      ['Băng keo trong 48mm 100 yard', 'Cuộn', 22000],
      ['Băng keo đục 48mm 100 yard', 'Cuộn', 22000],
      ['Băng keo giấy 24mm', 'Cuộn', 18000],
      ['Màng PE quấn hàng 2kg', 'Cuộn', 125000],
      ['Thùng carton 30x20x20cm', 'Cái', 14000],
      ['Thùng carton 40x30x30cm', 'Cái', 22000],
      ['Túi zip 20x30cm 100 cái', 'Tập', 65000],
      ['Xốp hơi chống sốc 10m', 'Cuộn', 95000],
      ['Dây rút nhựa 20cm 100 sợi', 'Tập', 32000],
    ],
  ],
];
const COMPANY_NAMES = [
  'An Phúc',
  'Bình Minh',
  'Minh Khang',
  'Hưng Thịnh',
  'Tân Việt',
  'Nam Sơn',
  'Đông Á',
  'Hải Đăng',
  'Phú Gia',
  'Thiên Long Xanh',
  'Việt Tâm',
  'Hoàng Gia',
  'Thanh Bình',
  'Đại Phát',
  'Sao Mai',
  'Bảo An',
  'Kim Ngân',
  'Gia Hưng',
  'Thành Công',
  'Ngọc Minh',
  'Tân Tiến',
  'Ánh Dương',
  'Hòa Bình',
  'Khánh Linh',
  'Phúc Lộc',
  'Trường Sơn',
  'Đức Tín',
  'Nhật Nam',
  'Vạn Thành',
  'Quốc Việt',
  'Hải Âu',
  'An Nhiên',
  'Minh Châu',
  'Trí Việt',
  'Tâm Đức',
  'Hoàng Phúc',
];
const LOCATIONS = [
  ['TP. Hồ Chí Minh', 'Quận 3', 'Phường Võ Thị Sáu', 'Đường Điện Biên Phủ'],
  ['Hà Nội', 'Quận Cầu Giấy', 'Phường Dịch Vọng', 'Đường Cầu Giấy'],
  ['Đà Nẵng', 'Quận Hải Châu', 'Phường Hải Châu', 'Đường Nguyễn Văn Linh'],
  ['Bình Dương', 'TP. Thủ Dầu Một', 'Phường Phú Hòa', 'Đường Phú Lợi'],
  ['Đồng Nai', 'TP. Biên Hòa', 'Phường Tân Hiệp', 'Đường Đồng Khởi'],
  ['Cần Thơ', 'Quận Ninh Kiều', 'Phường An Khánh', 'Đường Nguyễn Văn Cừ'],
];

export function buildDemoData({ passwordHashes, warehouse, anchor = DEMO_DATE }) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(anchor) || Number.isNaN(Date.parse(anchor))) {
    throw new Error('Invalid demo anchor date');
  }

  const day = (offset, hour = 0) =>
    new Date(Date.parse(anchor + 'T00:00:00Z') + offset * 86400000 + hour * 3600000);
  const data = {};
  const add = (table, key, row) => {
    const value = { id: demoId(`${table}:${key}`), ...row };

    (data[table] ??= []).push(value);

    return value;
  };
  const code = (prefix, n) => `DEMO-${prefix}-${String(n + 1).padStart(3, '0')}`;
  const users = DEMO_USERS.map(([name, role, full_name, status], index) =>
    add('users', name, {
      username: `demo.${name}`,
      password_hash: passwordHashes[index],
      full_name,
      email: `demo.${name}@b2b.example.test`,
      phone: `090800${String(index + 1).padStart(4, '0')}`,
      role,
      status: status ?? 'ACTIVE',
      created_at: day(-180),
      updated_at: day(-180),
    }),
  );
  const roleUser = (role) =>
    users.find((user) => user.role === role && user.status === 'ACTIVE').id;
  const wh = warehouse ?? {
    id: demoId('warehouses:main'),
    code: 'DEMO-WH-001',
    name: 'Kho văn phòng phẩm Minh An (demo)',
    address: 'Lô B2, Khu kho vận mẫu, TP. Hồ Chí Minh — địa chỉ giả lập cho đồ án',
    status: 'ACTIVE',
  };

  if (!warehouse) {
    (data.warehouses ??= []).push(wh);
  }

  const groups = [
    'Đại lý bán sỉ',
    'Doanh nghiệp',
    'Trường học và trung tâm',
    'Khách hàng chiến lược',
  ].map((name, i) =>
    add('customer_groups', i, { name, description: `Nhóm ${name.toLowerCase()} — dữ liệu demo` }),
  );
  const positions = [
    'Giám đốc',
    'Trưởng phòng mua hàng',
    'Nhân viên mua hàng',
    'Kế toán',
    'Thủ kho',
    'Hành chính văn phòng',
  ].map((name, i) => add('positions', i, { name }));
  const customers = COMPANY_NAMES.map((name, i) => {
    const location = LOCATIONS[i % LOCATIONS.length];
    const customer = add('customers', i, {
      code: code('KH', i),
      name: `${i % 4 === 2 ? 'Trung tâm đào tạo' : 'Công ty TNHH'} ${name} (demo)`,
      tax_code: `DEMO-KH-${String(i + 1).padStart(5, '0')}`,
      email: `muahang${i + 1}@khachhang.example.test`,
      phone: `091200${String(i + 1).padStart(4, '0')}`,
      customer_group_id: groups[i % 4].id,
      status: i >= 34 ? 'INACTIVE' : 'ACTIVE',
      created_at: day(-170 + i),
      updated_at: day(-10),
    });

    for (let j = 0; j < 2; j++) {
      add('customer_addresses', `${i}:${j}`, {
        customer_id: customer.id,
        address: `${20 + i * 3 + j}, ${location[3]}${j ? ', điểm nhận hàng phụ' : ', văn phòng chính'} (demo)`,
        province: location[0],
        district: location[1],
        ward: location[2],
        is_default: j === 0,
        deleted_at: null,
      });
      add('customer_contacts', `${i}:${j}`, {
        customer_id: customer.id,
        name: `${['Nguyễn Văn', 'Trần Thị', 'Lê Minh', 'Phạm Ngọc'][i % 4]} ${j ? 'Hà' : 'An'} ${i + 1}`,
        phone: `093${String(1000000 + i * 2 + j)}`,
        email: `lienhe${i + 1}.${j + 1}@khachhang.example.test`,
        position_id: positions[j ? 3 : 2].id,
        is_primary: j === 0,
        deleted_at: null,
      });
    }

    return customer;
  });

  // Soft-deleted history never competes with the live primary/default records.
  add('customer_contacts', 'archived', {
    customer_id: customers[0].id,
    name: 'Liên hệ cũ đã nghỉ (demo)',
    position_id: positions[2].id,
    is_primary: false,
    deleted_at: day(-20),
  });
  add('customer_addresses', 'archived', {
    customer_id: customers[0].id,
    address: 'Địa chỉ giao hàng cũ (demo)',
    is_default: false,
    deleted_at: day(-20),
  });
  const suppliers = [
    'Giấy Việt An',
    'Văn phòng phẩm Sao Bắc',
    'Thiết bị Đại Minh',
    'Bao bì Thành Đạt',
    'In ấn Hồng Hà',
    'Phân phối Nam Việt',
    'Vệ sinh An Khang',
    'Công nghệ Ánh Sao',
    'Vật tư Đông Phương',
    'Tổng hợp Phú Thịnh',
    'Kho vận Tân An',
    'Thương mại Đại Hưng',
  ].map((name, i) =>
    add('suppliers', i, {
      code: code('NCC', i),
      name: `Công ty ${name} (demo)`,
      tax_code: `DEMO-NCC-${String(i + 1).padStart(4, '0')}`,
      email: `kinhdoanh${i + 1}@nhacungcap.example.test`,
      phone: `098500${String(i + 1).padStart(4, '0')}`,
      address: `${35 + i}, tuyến kho vận mẫu ${(i % 3) + 1}, ${LOCATIONS[i % 6][0]} (demo)`,
      status: i === 11 ? 'INACTIVE' : 'ACTIVE',
      created_at: day(-175),
      updated_at: day(-175),
    }),
  );
  const products = CATALOG.flatMap(([name, entries], category) => {
    const cat = add('product_categories', category, {
      name,
      description: `${name} cho khách hàng doanh nghiệp`,
      status: 'ACTIVE',
    });

    return entries.map(([productName, unit, price], index) =>
      add('products', `${category}:${index}`, {
        code: code('SP', category * 9 + index),
        name: productName,
        category_id: cat.id,
        unit,
        base_price: money(price),
        status: category === 7 && index >= 7 ? 'INACTIVE' : 'ACTIVE',
        description: `${productName}; quy cách tính giá theo ${unit.toLowerCase()}. Sản phẩm mẫu cho đồ án.`,
        created_at: day(-178),
        updated_at: day(-15),
      }),
    );
  });
  const stock = new Map(
    products.map((product) => [product.id, { quantity: new Decimal(0), reserved: new Decimal(0) }]),
  );
  const ledger = (type, productId, quantity, referenceId, referenceType, offset) => {
    if (new Decimal(quantity).isZero()) {
      return;
    }

    add('inventory_transactions', `${type}:${referenceId}:${productId}`, {
      warehouse_id: wh.id,
      product_id: productId,
      type,
      quantity: String(quantity),
      reference_id: referenceId,
      reference_type: referenceType,
      created_by: roleUser('WAREHOUSE'),
      created_at: day(offset, 8),
      note: 'Giao dịch kho được đối soát từ chứng từ demo',
    });
    const balance = stock.get(productId);

    if (['RECEIPT', 'CUSTOMER_RETURN', 'ADJUSTMENT_IN'].includes(type)) {
      balance.quantity = balance.quantity.plus(quantity);
    }

    if (['DELIVERY', 'SUPPLIER_RETURN', 'ADJUSTMENT_OUT'].includes(type)) {
      balance.quantity = balance.quantity.minus(quantity);
    }

    if (type === 'RESERVATION') {
      balance.reserved = balance.reserved.plus(quantity);
    }

    if (type === 'RELEASE') {
      balance.reserved = balance.reserved.minus(quantity);
    }
  };

  for (let i = 0; i < 10; i++) {
    const status = i === 7 ? 'DRAFT' : i === 8 ? 'INACTIVE' : i === 9 ? 'EXPIRED' : 'ACTIVE';
    const list = add('price_lists', i, {
      name:
        [
          'Bảng giá chung',
          'Giá đại lý',
          'Giá doanh nghiệp',
          'Giá trường học',
          'Giá khách chiến lược',
          'Hợp đồng An Phúc',
          'Hợp đồng Bình Minh',
          'Dự thảo tháng tới',
          'Bảng giá tạm ngừng',
          'Bảng giá quý trước',
        ][i] + ' (demo)',
      start_date: day(i === 7 ? 10 : i === 9 ? -180 : -120),
      end_date: day(i === 9 ? -91 : 90),
      status,
      customer_group_id: i >= 1 && i <= 4 ? groups[i - 1].id : null,
      customer_id: i === 5 || i === 6 ? customers[i - 5].id : null,
    });

    for (const product of products.filter((product) => product.status === 'ACTIVE')) {
      for (const minQuantity of [1, 10, 50]) {
        add('price_list_items', `${i}:${product.id}:${minQuantity}`, {
          price_list_id: list.id,
          product_id: product.id,
          min_quantity: String(minQuantity),
          price: money(
            new Decimal(product.base_price)
              .mul(1 - (i <= 6 ? i * 0.01 : 0))
              .mul(minQuantity === 50 ? '0.94' : minQuantity === 10 ? '0.97' : '1'),
          ),
        });
      }
    }
  }

  for (let i = 0; i < 14; i++) {
    add('discount_policies', i, {
      name: `${i < 4 ? 'Ưu đãi theo nhóm' : i < 10 ? 'Khuyến mại sản phẩm' : 'Chương trình lịch sử/dự thảo'} ${i + 1} (demo)`,
      discount_type: i % 3 === 0 ? 'FIXED_AMOUNT' : 'PERCENTAGE',
      discount_value: i % 3 === 0 ? '2000' : String(2 + (i % 5)),
      min_quantity: '5',
      max_quantity: i % 2 ? null : '200',
      start_date: day(i === 10 ? 10 : -110),
      end_date: day(i === 13 ? -1 : 90),
      status: i === 10 ? 'DRAFT' : i === 11 ? 'INACTIVE' : i === 13 ? 'EXPIRED' : 'ACTIVE',
      customer_group_id: i < 4 ? groups[i].id : null,
      product_id: i >= 4 && i < 10 ? products[i * 2].id : null,
    });
  }

  // Opening stock comes from real linked purchase/receipt documents, never unexplained balances.
  for (let i = 0; i < 48; i++) {
    const initial = i < 18;
    const status = initial
      ? 'RECEIVED'
      : ['DRAFT', 'SUBMITTED', 'APPROVED', 'PARTIALLY_RECEIVED', 'RECEIVED', 'CANCELLED'][
          (i - 18) % 6
        ];
    const offset = initial
      ? -160 + i
      : status === 'RECEIVED' || status === 'PARTIALLY_RECEIVED'
        ? -120 + i
        : -18 + (i % 12);
    const lineProducts = initial
      ? products.slice(i * 4, i * 4 + 4)
      : Array.from({ length: 3 + (i % 3) }, (_, j) => products[(i * 7 + j) % 70]);
    const order = add('import_orders', i, {
      code: code('PN', i),
      supplier_id: suppliers[i % 11].id,
      created_by: roleUser('PURCHASING'),
      status,
      order_date: day(offset),
      expected_date: day(offset + 7),
      total_amount: '0',
      note: `Đơn nhập ${initial ? 'tạo tồn kho đầu kỳ' : 'bổ sung hàng'} (demo)`,
    });
    const items = lineProducts.map((product, j) => {
      const quantity = initial ? 400 + j * 20 : 40 + j * 10;
      const received =
        status === 'RECEIVED' ? quantity : status === 'PARTIALLY_RECEIVED' ? quantity / 2 : 0;
      const unitPrice = money(new Decimal(product.base_price).mul('0.70'));

      return add('import_order_items', `${i}:${j}`, {
        import_order_id: order.id,
        product_id: product.id,
        quantity: String(quantity),
        received_quantity: String(received),
        unit_price: unitPrice,
        total_amount: money(new Decimal(quantity).mul(unitPrice)),
      });
    });

    order.total_amount = sum(items, 'total_amount');
    const batches =
      status === 'RECEIVED' && i % 3 === 0
        ? 2
        : ['RECEIVED', 'PARTIALLY_RECEIVED'].includes(status)
          ? 1
          : 0;

    for (let batch = 0; batch < batches; batch++) {
      const receipt = add('product_receipts', `${i}:${batch}`, {
        code: `DEMO-NK-${i + 1}-${batch + 1}`,
        import_order_id: order.id,
        warehouse_id: wh.id,
        received_date: day(offset + batch + 1),
        status: 'POSTED',
        received_by: roleUser('WAREHOUSE'),
        note: 'Đã kiểm đếm đúng quy cách (demo)',
      });

      for (const item of items) {
        const quantity = new Decimal(item.received_quantity).div(batches).toString();

        add('product_receipt_items', `${receipt.id}:${item.id}`, {
          product_receipt_id: receipt.id,
          import_order_item_id: item.id,
          quantity,
          note: 'Hàng nguyên kiện',
        });
        ledger(
          'RECEIPT',
          item.product_id,
          quantity,
          receipt.id,
          'PRODUCT_RECEIPT',
          offset + batch + 1,
        );
      }
    }

    if (status === 'APPROVED' || status === 'CANCELLED') {
      const receipt = add('product_receipts', `${i}:pending`, {
        code: `DEMO-NK-${i + 1}-CHO`,
        import_order_id: order.id,
        warehouse_id: wh.id,
        received_date: day(offset + 1),
        status: status === 'APPROVED' ? 'DRAFT' : 'CANCELLED',
        received_by: roleUser('WAREHOUSE'),
        note: status === 'APPROVED' ? 'Nháp: chưa cộng tồn kho' : 'Đã hủy cùng đơn nhập',
      });

      for (const item of items) {
        add('product_receipt_items', `${receipt.id}:${item.id}`, {
          product_receipt_id: receipt.id,
          import_order_item_id: item.id,
          quantity: item.quantity,
        });
      }
    }
  }

  const saleMath = (quantity, price, percent) => {
    const subtotal = new Decimal(quantity).mul(price);
    const discount = subtotal.mul(percent).div(100).toDecimalPlaces(4);
    const tax = subtotal.minus(discount).mul('0.10').toDecimalPlaces(4); // Illustrative demo VAT, not tax guidance.

    return {
      quantity: String(quantity),
      unit_price: money(price),
      discount_percent: String(percent),
      discount_amount: money(discount),
      tax_percent: '10',
      total_amount: money(subtotal.minus(discount).plus(tax)),
    };
  };
  const totals = (items) => ({
    subtotal: money(
      items.reduce(
        (n, item) => n.plus(new Decimal(item.quantity).mul(item.unit_price)),
        new Decimal(0),
      ),
    ),
    discount_amount: sum(items, 'discount_amount'),
    tax_amount: money(
      items.reduce(
        (n, item) =>
          n.plus(
            new Decimal(item.total_amount)
              .minus(new Decimal(item.quantity).mul(item.unit_price))
              .plus(item.discount_amount),
          ),
        new Decimal(0),
      ),
    ),
    total_amount: sum(items, 'total_amount'),
  });
  const eligibleReturns = [];

  for (let i = 0; i < 72; i++) {
    const customer = customers[i % 34];
    const contact = data.customer_contacts.find(
      (row) => row.customer_id === customer.id && row.is_primary,
    );
    const address = data.customer_addresses.find(
      (row) => row.customer_id === customer.id && row.is_default,
    );
    const hasOrder = i < 54;
    const offset = hasOrder ? -65 + i : -8 + (i % 5);
    const quoteStatus = hasOrder
      ? 'ACCEPTED'
      : ['DRAFT', 'SENT', 'REJECTED', 'EXPIRED', 'CANCELLED', 'SENT'][(i - 54) % 6];
    const request = add('sale_requests', i, {
      code: code('YC', i),
      status: hasOrder
        ? 'APPROVED'
        : i < 60
          ? quoteStatus === 'DRAFT'
            ? 'SUBMITTED'
            : quoteStatus === 'CANCELLED'
              ? 'CANCELLED'
              : 'QUOTED'
          : ['DRAFT', 'SUBMITTED', 'REJECTED', 'CANCELLED'][i % 4],
      requested_date: day(offset - 3),
      requested_by_contact_id: contact.id,
      note: 'Yêu cầu cung cấp vật tư văn phòng theo định kỳ (demo)',
    });
    const requested = Array.from({ length: 3 + (i % 3) }, (_, j) => ({
      product: products[(i * 5 + j * 3) % 70],
      quantity: 4 + ((i + j) % 5) * 2,
    }));

    requested.forEach(({ product, quantity }, j) =>
      add('sale_request_items', `${i}:${j}`, {
        sale_request_id: request.id,
        product_id: product.id,
        quantity: String(quantity),
        note: 'Giao nguyên hộp theo quy cách sản phẩm',
      }),
    );

    if (i >= 60) {
      continue;
    }

    const quote = add('quotations', i, {
      code: code('BG', i),
      created_by: roleUser('SALES'),
      status: quoteStatus,
      valid_from: day(offset - 2),
      valid_until: day(quoteStatus === 'EXPIRED' ? -1 : offset + 12),
      customer_id: customer.id,
      sale_request_id: request.id,
      note: 'Báo giá mẫu: VAT minh họa 10%, không phải chứng từ thuế thật',
      rejection_reason: quoteStatus === 'REJECTED' ? 'Khách chọn lịch mua hàng khác' : null,
      subtotal: '0',
      discount_amount: '0',
      tax_amount: '0',
      total_amount: '0',
    });
    const quoted = requested.map(({ product, quantity }, j) =>
      add('quotation_items', `${i}:${j}`, {
        quotation_id: quote.id,
        product_id: product.id,
        ...saleMath(quantity, product.base_price, i % 4 === 0 ? 3 : 0),
      }),
    );

    Object.assign(quote, totals(quoted));

    if (!hasOrder) {
      continue;
    }

    const status = [
      'DRAFT',
      'CONFIRMED',
      'PROCESSING',
      'PARTIALLY_DELIVERED',
      'DELIVERED',
      'COMPLETED',
      'CANCELLED',
      'CONFIRMED',
      'DELIVERED',
    ][i % 9];
    const order = add('sales_orders', i, {
      code: code('DH', i),
      created_by: roleUser('SALES'),
      status,
      order_date: day(offset),
      payment_due_date: day(offset + 21),
      payment_status: 'UNPAID',
      customer_id: customer.id,
      request_id: request.id,
      quotation_id: quote.id,
      shipping_address_id: address.id,
      ...totals(quoted),
      note: 'Đơn bán lấy đúng giá và quy cách từ báo giá được chấp nhận (demo)',
    });
    const items = quoted.map((line, j) => {
      const { id, quotation_id, ...fields } = line;

      return add('sale_order_items', `${i}:${j}`, {
        ...fields,
        sales_order_id: order.id,
        delivered_quantity: ['DELIVERED', 'COMPLETED'].includes(status)
          ? line.quantity
          : status === 'PARTIALLY_DELIVERED'
            ? String(Number(line.quantity) / 2)
            : '0',
      });
    });
    const shipped = ['PARTIALLY_DELIVERED', 'DELIVERED', 'COMPLETED'].includes(status);
    // Half of fully delivered orders use two batches, with independent invoices.
    const deliveryStatuses = shipped
      ? i % 9 === 8
        ? ['DELIVERED', 'DELIVERED']
        : ['DELIVERED']
      : status === 'CANCELLED'
        ? ['CANCELLED']
        : status === 'PROCESSING'
          ? ['PREPARING']
          : status === 'CONFIRMED'
            ? [i % 2 ? 'PENDING' : 'FAILED']
            : [];
    const invoiceRows = [];
    const offsetDelivery = offset + 2;

    for (let batch = 0; batch < deliveryStatuses.length; batch++) {
      const deliveryStatus = deliveryStatuses[batch];
      const delivery = add('deliveries', `${i}:${batch}`, {
        code: `DEMO-GH-${i + 1}-${batch + 1}`,
        batch_no: `DOT-${batch + 1}`,
        warehouse_id: wh.id,
        assigned_to: roleUser('DELIVERY'),
        status: deliveryStatus,
        delivery_date: day(offsetDelivery + batch),
        delivered_at: deliveryStatus === 'DELIVERED' ? day(offsetDelivery + batch, 6) : null,
        received_by: deliveryStatus === 'DELIVERED' ? contact.name : null,
        failure_reason: deliveryStatus === 'FAILED' ? 'Khách hẹn lại ngày nhận hàng' : null,
        cancel_reason: deliveryStatus === 'CANCELLED' ? 'Khách hủy trước khi xuất kho' : null,
        sales_order_id: order.id,
        shipping_address_id: address.id,
        note: 'Đợt giao hàng mẫu',
      });
      const deliveryItems = items.map((item) =>
        add('delivery_items', `${delivery.id}:${item.id}`, {
          delivery_id: delivery.id,
          sale_order_item_id: item.id,
          quantity: shipped
            ? new Decimal(item.delivered_quantity).div(deliveryStatuses.length).toString()
            : item.quantity,
        }),
      );

      if (deliveryStatus !== 'DELIVERED') {
        continue;
      }

      deliveryItems.forEach((line, j) =>
        ledger(
          'DELIVERY',
          items[j].product_id,
          line.quantity,
          delivery.id,
          'DELIVERY',
          offsetDelivery + batch,
        ),
      );
      const invoiceType =
        status === 'COMPLETED'
          ? 'PAID'
          : ['ISSUED', 'PARTIALLY_PAID', 'OVERDUE', 'DRAFT'][Math.floor(i / 9) % 4];
      const makeInvoice = (suffix, invoiceStatus) => {
        const invoice = add('invoices', `${i}:${batch}:${suffix}`, {
          code: `DEMO-HD-${i + 1}-${batch + 1}${suffix}`,
          delivery_id: delivery.id,
          invoice_date: day(offsetDelivery + batch),
          due_date: day(
            invoiceStatus === 'OVERDUE'
              ? Math.min(-1, offsetDelivery + batch + 5)
              : invoiceStatus === 'ISSUED' || invoiceStatus === 'PARTIALLY_PAID'
                ? Math.max(10, offsetDelivery + batch + 21)
                : offsetDelivery + batch + 21,
          ),
          subtotal: '0',
          discount_amount: '0',
          tax_amount: '0',
          total_amount: '0',
          paid_amount: '0',
          status: invoiceStatus,
          void_reason:
            invoiceStatus === 'VOID'
              ? 'Sai thông tin tham chiếu; đã lập hóa đơn thay thế (demo)'
              : null,
          sales_order_id: order.id,
          customer_id: customer.id,
        });
        const invoiceItems = deliveryItems.map((line, j) => {
          const original = items[j];
          const calculated = saleMath(
            line.quantity,
            original.unit_price,
            original.discount_percent,
          );
          const tax = new Decimal(calculated.total_amount)
            .minus(new Decimal(line.quantity).mul(original.unit_price))
            .plus(calculated.discount_amount);

          return add('invoice_items', `${invoice.id}:${line.id}`, {
            invoice_id: invoice.id,
            delivery_item_id: line.id,
            product_id: original.product_id,
            quantity: line.quantity,
            unit_price: original.unit_price,
            discount_amount: calculated.discount_amount,
            tax_amount: money(tax),
            total_amount: calculated.total_amount,
          });
        });

        invoice.subtotal = money(
          invoiceItems.reduce(
            (n, row) => n.plus(new Decimal(row.quantity).mul(row.unit_price)),
            new Decimal(0),
          ),
        );
        invoice.discount_amount = sum(invoiceItems, 'discount_amount');
        invoice.tax_amount = sum(invoiceItems, 'tax_amount');
        invoice.total_amount = sum(invoiceItems, 'total_amount');

        return invoice;
      };

      if (i % 9 === 8 && batch === 0 && i < 30) {
        makeInvoice('V', 'VOID');
      }

      const invoice = makeInvoice('', invoiceType);

      invoiceRows.push(invoice);

      if (
        invoiceType === 'PAID' ||
        invoiceType === 'PARTIALLY_PAID' ||
        (invoiceType === 'OVERDUE' && i % 2)
      ) {
        const paid =
          invoiceType === 'PAID'
            ? invoice.total_amount
            : money(new Decimal(invoice.total_amount).mul('0.4'));

        invoice.paid_amount = paid;
        const payment = add('payments', invoice.id, {
          code: `DEMO-TT-${i + 1}-${batch + 1}`,
          amount: paid,
          payment_date: day(offsetDelivery + batch + 1, 8),
          method: i % 2 ? 'BANK_TRANSFER' : 'CASH',
          reference: `DEMO-BANK-${i + 1}-${batch + 1}`,
          status: 'COMPLETED',
          created_by: roleUser('ACCOUNTANT'),
          customer_id: customer.id,
        });

        add('payment_allocations', payment.id, {
          payment_id: payment.id,
          invoice_id: invoice.id,
          amount: paid,
        });
      }
    }

    const issued = invoiceRows.filter((invoice) => !['DRAFT', 'VOID'].includes(invoice.status));
    const totalPaid = new Decimal(sum(issued, 'paid_amount'));

    order.payment_status = issued.some((invoice) => invoice.status === 'OVERDUE')
      ? 'OVERDUE'
      : totalPaid.gte(order.total_amount)
        ? 'PAID'
        : totalPaid.gt(0)
          ? 'PARTIALLY_PAID'
          : 'UNPAID';

    for (const item of items) {
      if (shipped) {
        const consumed = add('stock_reservations', `${item.id}:consumed`, {
          warehouse_id: wh.id,
          sale_order_item_id: item.id,
          quantity: item.delivered_quantity,
          status: 'CONSUMED',
          release_reason: null,
          created_at: day(offset, 8),
        });

        ledger(
          'RESERVATION',
          item.product_id,
          item.delivered_quantity,
          consumed.id,
          'STOCK_RESERVATION',
          offset,
        );
        ledger(
          'RELEASE',
          item.product_id,
          item.delivered_quantity,
          consumed.id,
          'STOCK_RESERVATION',
          offsetDelivery,
        );
      }

      const remaining = new Decimal(item.quantity).minus(item.delivered_quantity);

      if (remaining.gt(0) && status !== 'DRAFT') {
        const cancelled = status === 'CANCELLED';
        const reservation = add('stock_reservations', `${item.id}:remaining`, {
          warehouse_id: wh.id,
          sale_order_item_id: item.id,
          quantity: remaining.toString(),
          status: cancelled ? 'RELEASED' : 'ACTIVE',
          release_reason: cancelled ? 'Đơn bán bị hủy trước khi giao' : null,
          created_at: day(offset, 8),
        });

        ledger(
          'RESERVATION',
          item.product_id,
          remaining,
          reservation.id,
          'STOCK_RESERVATION',
          offset,
        );

        if (cancelled) {
          ledger(
            'RELEASE',
            item.product_id,
            remaining,
            reservation.id,
            'STOCK_RESERVATION',
            offset + 1,
          );
        }
      }
    }

    if (shipped) {
      eligibleReturns.push({ order, items, contact, offset: offsetDelivery + 4 });
    }
  }

  for (let i = 0; i < 6; i++) {
    add('payments', `unallocated:${i}`, {
      code: `DEMO-TT-CHO-${i + 1}`,
      amount: String(500000 + i * 100000),
      payment_date: day(-i - 1, 8),
      method: 'BANK_TRANSFER',
      reference: `DEMO-TT-REF-${i + 1}`,
      status: ['PENDING', 'FAILED', 'CANCELLED'][i % 3],
      created_by: roleUser('ACCOUNTANT'),
      customer_id: customers[i].id,
    });
  }

  for (let i = 0; i < 12; i++) {
    const { order, items, contact, offset } = eligibleReturns[i];
    const status = ['REQUESTED', 'APPROVED', 'REJECTED', 'RECEIVED', 'COMPLETED', 'CANCELLED'][
      i % 6
    ];
    const saleReturn = add('sale_returns', i, {
      code: code('TH', i),
      sales_order_id: order.id,
      created_by: roleUser('SALES'),
      requested_by_contact_id: contact.id,
      status,
      reason:
        i % 2
          ? 'Bao bì ngoài móp trong vận chuyển; kiểm tra theo từng dòng'
          : 'Khách đặt dư; yêu cầu trả hàng còn nguyên kiện',
      created_at: day(offset, 8),
    });

    for (let j = 0; j < 2; j++) {
      const item = items[j];
      const condition = j === 0 ? 'RESALABLE' : i % 2 ? 'DAMAGED' : 'DEFECTIVE';

      add('sale_return_items', `${i}:${j}`, {
        sale_return_id: saleReturn.id,
        sale_order_item_id: item.id,
        quantity: '1',
        condition,
        note:
          condition === 'RESALABLE'
            ? 'Nguyên kiện, có thể nhập lại'
            : 'Cách ly hàng lỗi, không cộng tồn bán được',
      });

      if (['RECEIVED', 'COMPLETED'].includes(status) && condition === 'RESALABLE') {
        ledger('CUSTOMER_RETURN', item.product_id, '1', saleReturn.id, 'SALE_RETURN', offset + 1);
      }
    }

    if (status !== 'CANCELLED') {
      add('approval_requests', `return:${i}`, {
        type: 'SALE_RETURN',
        reference_id: saleReturn.id,
        status:
          status === 'REQUESTED' ? 'PENDING' : status === 'REJECTED' ? 'REJECTED' : 'APPROVED',
        reason:
          status === 'REJECTED'
            ? 'Không đủ điều kiện trả hàng'
            : 'Kiểm tra điều kiện trả hàng theo chính sách demo',
        requested_by: roleUser('SALES'),
        processed_by: status === 'REQUESTED' ? null : roleUser('MANAGER'),
        created_at: day(offset, 9),
        processed_at: status === 'REQUESTED' ? null : day(offset, 10),
      });
    }
  }

  for (let i = 0; i < 10; i++) {
    const status = [
      'DRAFT',
      'PENDING_APPROVAL',
      'APPROVED',
      'POSTED',
      'REJECTED',
      'CANCELLED',
      'POSTED',
      'POSTED',
      'DRAFT',
      'PENDING_APPROVAL',
    ][i];
    const adjustment = add('stock_adjustments', i, {
      code: code('KK', i),
      warehouse_id: wh.id,
      status,
      reason: 'Kiểm kê cuối kỳ, đối chiếu hàng nguyên kiện (demo)',
      created_by: roleUser('WAREHOUSE'),
      approved_by: ['APPROVED', 'POSTED'].includes(status) ? roleUser('MANAGER') : null,
      created_at: day(-2, 9),
    });

    for (let j = 0; j < 3; j++) {
      const product = products[(i * 3 + j) % 70];
      const quantity = stock.get(product.id).quantity;
      const difference = j % 2 ? -2 : 3;

      add('stock_adjustment_items', `${i}:${j}`, {
        stock_adjustment_id: adjustment.id,
        product_id: product.id,
        system_quantity: quantity.toString(),
        actual_quantity: quantity.plus(difference).toString(),
        difference: String(difference),
      });

      if (status === 'POSTED') {
        ledger(
          difference > 0 ? 'ADJUSTMENT_IN' : 'ADJUSTMENT_OUT',
          product.id,
          Math.abs(difference),
          adjustment.id,
          'STOCK_ADJUSTMENT',
          -1,
        );
      }
    }

    if (status !== 'DRAFT') {
      add('approval_requests', `adjustment:${i}`, {
        type: 'STOCK_ADJUSTMENT',
        reference_id: adjustment.id,
        status:
          status === 'PENDING_APPROVAL'
            ? 'PENDING'
            : status === 'REJECTED'
              ? 'REJECTED'
              : status === 'CANCELLED'
                ? 'CANCELLED'
                : 'APPROVED',
        reason:
          status === 'REJECTED' ? 'Cần đính kèm biên bản kiểm kê' : 'Đối chiếu chênh lệch tồn kho',
        requested_by: roleUser('WAREHOUSE'),
        processed_by: status === 'PENDING_APPROVAL' ? null : roleUser('MANAGER'),
        created_at: day(-2, 10),
        processed_at: status === 'PENDING_APPROVAL' ? null : day(-1, 7),
      });
    }
  }

  for (const policy of data.discount_policies) {
    add('approval_requests', `policy:${policy.id}`, {
      type: 'DISCOUNT_POLICY',
      reference_id: policy.id,
      status: policy.status === 'DRAFT' ? 'PENDING' : 'APPROVED',
      reason: 'Chính sách chiết khấu mẫu đã được xem xét',
      requested_by: roleUser('SALES'),
      processed_by: policy.status === 'DRAFT' ? null : roleUser('MANAGER'),
      created_at: day(-115),
      processed_at: policy.status === 'DRAFT' ? null : day(-111),
    });
  }

  for (const product of products) {
    const balance = stock.get(product.id);

    if (balance.quantity.lt(balance.reserved) || balance.reserved.lt(0)) {
      throw new Error(`Insufficient stock for ${product.code}`);
    }

    add('inventory', product.id, {
      warehouse_id: wh.id,
      product_id: product.id,
      quantity: balance.quantity.toString(),
      reserved_quantity: balance.reserved.toString(),
      updated_at: day(-1, 8),
    });
  }

  return {
    data,
    warehouse: wh,
    anchor,
    accounts: users.map(({ username, role, status }) => ({ username, role, status })),
  };
}
