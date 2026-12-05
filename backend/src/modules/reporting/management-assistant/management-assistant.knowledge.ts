export function normalize(question: string) {
  return question
    .toLowerCase()
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .replaceAll('đ', 'd')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

export const guides = [
  {
    topics: ['tao phieu nhap', 'nhan hang', 'nhap hang'],
    permission: 'purchases.read',
    title: 'Nhập hàng',
    href: '/exchange/imports',
    text: 'Vào Nhập hàng → Tạo mới, chọn nhà cung cấp và nơi nhận, thêm hàng rồi lưu phiếu. Mở phiếu để xác nhận chuyển hàng và nhập số lượng thực nhận. Tồn kho chỉ tăng khi xác nhận nhận hàng.',
  },
  {
    topics: ['chuyen kho', 'chuyen hang'],
    permission: 'stock-transfers.read',
    title: 'Chuyển kho',
    href: '/exchange/exports',
    text: 'Vào Giao dịch → Xuất hàng để mở phiếu chuyển. Chọn nơi gửi và nơi nhận. Sau khi xuất, theo dõi phiếu và xác nhận hàng đến tại nơi nhận theo quyền được cấp.',
  },
  {
    topics: ['ton kho', 'kiem tra ton', 'xem ton'],
    permission: 'inventory.read',
    title: 'Tồn kho',
    href: '/inventory/stock',
    text: 'Mở Tồn kho và chọn nơi cần xem. Tìm theo tên hoặc mã sản phẩm để xem số lượng.',
  },
  {
    topics: ['doanh thu', 'bao cao ban hang', 'bao cao doanh thu'],
    permission: 'dashboard.branch-performance',
    title: 'Báo cáo doanh thu',
    href: '/reports/revenue',
    text: 'Mở Báo cáo doanh thu, chọn kỳ báo cáo và phạm vi chi nhánh cần xem.',
  },
  {
    topics: ['nha cung cap', 'cong no'],
    permission: 'suppliers.read',
    title: 'Nhà cung cấp',
    href: '/exchange/suppliers',
    text: 'Mở Nhà cung cấp, chọn nhà cung cấp cần kiểm tra rồi mở phần công nợ để đối chiếu các giao dịch.',
  },
  {
    topics: ['hoa don ban', 'hoa don'],
    permission: 'invoices.read',
    title: 'Hóa đơn bán hàng',
    href: '/sales/invoices',
    text: 'Mở Hóa đơn bán hàng và tìm chứng từ theo thông tin đơn hàng.',
  },
  {
    topics: ['hoan hang', 'tra hang'],
    permission: 'returns.read',
    title: 'Trả hàng',
    href: '/order-returns',
    text: 'Mở Trả hàng để tra phiếu trả và trạng thái xử lý. Kiểm tra đơn gốc và các dòng hàng trước khi xác nhận.',
  },
  {
    topics: ['giao hang', 'van don'],
    permission: 'deliveries.read',
    title: 'Giao hàng',
    href: '/fulfillment/deliveries',
    text: 'Mở Giao hàng để tìm vận đơn và theo dõi trạng thái giao. Mở vận đơn để xem đơn bán liên quan.',
  },
  {
    topics: ['khach hang'],
    permission: 'customers.read',
    title: 'Khách hàng',
    href: '/crm/customers',
    text: 'Mở Khách hàng và tìm theo tên hoặc mã khách. Mở hồ sơ để xem thông tin và giao dịch theo quyền được cấp.',
  },
  {
    topics: ['bao gia'],
    permission: 'orders.read',
    title: 'Báo giá',
    href: '/sales/quotations',
    text: 'Mở Đơn hàng → Báo giá. Bạn có thể tìm theo mã hoặc khách hàng và lọc trạng thái. Nếu có quyền ghi, chọn Tạo báo giá để lưu nháp, hoặc mở báo giá để ghi nhận trạng thái.',
  },
  {
    topics: ['nhom khach hang', 'nhom kh', 'gan khach vao nhom', 'them thanh vien vao nhom'],
    permission: 'customers.read',
    title: 'Nhóm khách hàng',
    href: '/crm/customer-groups',
    text: 'Mở CRM → Nhóm khách hàng → Thành viên để xem danh sách. Nếu có quyền ghi khách hàng, bạn có thể tìm theo tên hoặc mã rồi gán vào nhóm, hoặc chọn Bỏ gán ở dòng thành viên.',
  },
  {
    topics: ['chuc vu lien he', 'chuc danh lien he', 'chuc vu nguoi lien he'],
    permission: 'customers.read',
    title: 'Chức vụ liên hệ',
    href: '/crm/positions',
    text: 'Mở CRM → Chức vụ liên hệ để xem danh sách và tìm chức vụ theo tên.',
  },
] as const;

export const intents = [
  'attention',
  'guide',
  'locations',
  'catalog',
  'stock',
  'receipts',
  'orders',
  'quotations',
  'customerGroups',
  'contactPositions',
  'invoices',
  'deliveries',
  'returns',
  'transfers',
  'supplierDebt',
  'cash',
  'profit',
  'sales',
  'products',
  'staff',
  'unknown',
] as const;

export type Intent = (typeof intents)[number];

export const customerGroupWording = /\bnhom (khach hang|kh)\b/;

export const groupMemberWording =
  /\b(thanh vien|gom (nhung )?ai|nhung ai|ai thuoc|khach hang (trong|thuoc|cua) nhom|khach hang nao|bao nhieu khach( hang)?|may khach( hang)?|danh sach khach)\b/;

export const contactPositionWording = /\b(chuc vu|chuc danh) (nguoi )?lien he\b/;

export function classify(question: string): Intent {
  if (
    /\b(hom nay|viec can xu ly)\b/.test(question) &&
    /\b(viec gi can xu ly|viec nao can xu ly|viec can xu ly|can xu ly (gi|viec gi)|can lam gi|nen xu ly gi)\b/.test(
      question,
    )
  ) {
    return 'attention';
  }

  if (/\b(cach|huong dan|o dau|lam sao|nhu the nao|quy trinh)\b/.test(question)) {
    return 'guide';
  }

  if (/\b(bao gia|rag x bg \d+|bg [0-9a-f]{8})\b/.test(question)) {
    return 'quotations';
  }

  if (
    customerGroupWording.test(question) ||
    (/\bnhom\b/.test(question) && groupMemberWording.test(question))
  ) {
    return 'customerGroups';
  }

  if (contactPositionWording.test(question)) {
    return 'contactPositions';
  }

  if (/\b(so thu chi|dong tien|thu chi|tong thu|tong chi|da thu|da chi)\b/.test(question)) {
    return 'cash';
  }

  if (/\b(loi nhuan|lai gop|tien lai)\b/.test(question)) {
    return 'profit';
  }

  if (/\b(ban chay|ban nhieu nhat)\b/.test(question)) {
    return 'products';
  }

  if (/\b(doanh thu|doanh so)\b/.test(question)) {
    return 'sales';
  }

  if (
    /\b(cong no|dang no|con no|no bao nhieu)\b/.test(question) &&
    /\b(nha cung cap|ncc)\b/.test(question)
  ) {
    return 'supplierDebt';
  }

  if (/\b(tra hang|hoan hang|phieu tra)\b/.test(question)) {
    return 'returns';
  }

  if (/\b(chuyen kho|chuyen hang|phieu chuyen|phieu xuat)\b/.test(question)) {
    return 'transfers';
  }

  if (/\bhoa don\b/.test(question) && !/\b(nhap|nha cung cap|mua vao)\b/.test(question)) {
    return 'invoices';
  }

  if (
    /\b(giao hang|van don|dang giao|da giao|giao thanh cong|giao that bai|phieu giao)\b/.test(
      question,
    )
  ) {
    return 'deliveries';
  }

  if (
    /\b(ton kho|ton hang|ton kha dung|kiem tra kho|check kho|con bao nhieu|con may|con hang|het hang|sap het hang|ton bao nhieu|con o kho)\b/.test(
      question,
    ) &&
    !/\b(nhan vien|nhan su|don hang|don ban|khach hang|nha cung cap)\b/.test(question)
  ) {
    return 'stock';
  }

  if (/\b(phieu nhap|da nhan|nhap hang)\b/.test(question)) {
    return 'receipts';
  }

  if (/\b(don hang|ma don|don ban|don da thanh toan|don chua thanh toan)\b/.test(question)) {
    return 'orders';
  }

  if (/\b(nhan vien|nhan su|cham cong|check in|check out)\b/.test(question)) {
    return 'staff';
  }

  if (/\b(sku|san pham|nha cung cap|ma hang|khach hang)\b/.test(question)) {
    return 'catalog';
  }

  if (
    /\b(chi nhanh|kho)\b/.test(question) &&
    /\b(co|may|bao nhieu|tong so|liet ke|danh sach)\b/.test(question)
  ) {
    return 'locations';
  }

  return 'unknown';
}

export function reportPeriod(question: string, now: Date) {
  const dates = question.match(/\b\d{4}-\d{2}-\d{2}\b/g) ?? [];

  if (dates.length) {
    if (
      dates.length > 2 ||
      dates.some((date) => {
        const value = new Date(date);

        return !Number.isFinite(value.getTime()) || value.toISOString().slice(0, 10) !== date;
      })
    ) {
      return undefined;
    }

    const [from, to = from] = dates;

    return from && to && from <= to ? { from, to } : undefined;
  }

  const today = new Date(now.getTime() + 7 * 3_600_000);
  const from = new Date(today);
  const to = new Date(today);
  const phrase = normalize(question);

  if (/\bhom qua\b/.test(phrase)) {
    from.setUTCDate(from.getUTCDate() - 1);

    return { from: from.toISOString().slice(0, 10), to: from.toISOString().slice(0, 10) };
  }

  if (/\btuan (nay|truoc)\b/.test(phrase)) {
    from.setUTCDate(from.getUTCDate() - ((from.getUTCDay() + 6) % 7));

    if (/\btuan truoc\b/.test(phrase)) {
      to.setTime(from.getTime() - 86_400_000);
      from.setUTCDate(from.getUTCDate() - 7);
    }
  } else if (/\bthang (nay|truoc)\b/.test(phrase)) {
    from.setUTCDate(1);

    if (/\bthang truoc\b/.test(phrase)) {
      to.setTime(from.getTime() - 86_400_000);
      from.setUTCMonth(from.getUTCMonth() - 1);
    }
  } else if (!/\bhom nay\b/.test(phrase)) {
    return undefined;
  }

  return { from: from.toISOString().slice(0, 10), to: to.toISOString().slice(0, 10) };
}

export function mentionsPeriod(question: string) {
  return (
    /\b\d{4}-\d{2}-\d{2}\b/.test(question) ||
    /\b(hom (nay|qua|kia)|tuan (nay|truoc|sau|\d+)|thang (nay|truoc|sau|\d+)|nam (nay|ngoai|\d+)|ngay \d+|gan day|quy (nay|truoc|\d+))\b/.test(
      normalize(question),
    )
  );
}
