export type BillingCycle = 'monthly' | 'yearly';

export type PlanKind = 'trial' | 'plus' | 'pro';

export const planFeatures: Record<PlanKind, string[]> = {
  trial: [
    'Dùng thử 7 ngày miễn phí',
    'Tối đa 2 chi nhánh',
    'Tối đa 1 kho',
    'Tối đa 100 sản phẩm',
    'Tối đa 2 nhân viên',
    'Bán hàng POS & báo cáo cơ bản',
  ],
  plus: [
    'Tối đa 3 chi nhánh',
    'Tối đa 2 kho',
    'Tối đa 1.000 sản phẩm',
    'Tối đa 5 nhân viên',
    'Quản lý kho & chuyển kho chi nhánh',
    'Quản lý nhân sự & lịch làm việc',
  ],
  pro: [
    'Không giới hạn chi nhánh',
    'Không giới hạn kho',
    'Không giới hạn sản phẩm',
    'Không giới hạn nhân viên',
    'Tất cả tính năng gói Plus',
    'Hỗ trợ ưu tiên',
  ],
};

export function planName(kind: PlanKind, cycle: BillingCycle): string {
  if (kind === 'trial') {
    return 'Trial';
  }

  return `${kind === 'plus' ? 'Plus' : 'Pro'}${cycle === 'yearly' ? ' Năm' : ''}`;
}

export function planPrice(kind: PlanKind, cycle: BillingCycle): string {
  if (kind === 'trial') {
    return 'Miễn phí';
  }

  if (kind === 'plus') {
    return cycle === 'yearly' ? '948.000đ' : '99.000đ';
  }

  return cycle === 'yearly' ? '2.868.000đ' : '299.000đ';
}

export function planPeriod(kind: PlanKind, cycle: BillingCycle): string {
  if (kind === 'trial') {
    return '7 ngày dùng thử';
  }

  if (cycle === 'yearly') {
    return kind === 'plus' ? 'Mỗi năm (~79.000đ/tháng)' : 'Mỗi năm (~239.000đ/tháng)';
  }

  return 'Mỗi tháng';
}
