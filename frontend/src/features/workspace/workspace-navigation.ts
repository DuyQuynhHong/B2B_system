import {
  ArrowLeftRight,
  Boxes,
  CalendarDays,
  ChartColumn,
  ClipboardList,
  LayoutDashboard,
  Package,
  PlusSquare,
  Receipt,
  Send,
  ShieldCheck,
  Tags,
  Ticket,
  Truck,
  UserRound,
  Users,
  Vault,
  type LucideIcon,
} from 'lucide-react';

import { appRoutes } from '@/lib/routes';

export interface WorkspaceNavigationItem {
  label: string;
  href: string;
  icon?: LucideIcon;
}

export interface WorkspaceNavigationGroup {
  label: string;
  icon?: LucideIcon;
  badge?: string;
  collapsible?: boolean;
  sectionLabel?: string;
  items: readonly WorkspaceNavigationItem[];
}

export const workspaceNavigation: readonly WorkspaceNavigationGroup[] = [
  {
    label: 'Quản lý',
    collapsible: false,
    items: [{ label: 'Tổng quan', href: appRoutes.dashboard, icon: LayoutDashboard }],
  },
  {
    label: 'Báo cáo',
    icon: ChartColumn,
    items: [
      { label: 'Tổng hợp', href: appRoutes.reports },
      { label: 'Nhân viên', href: appRoutes.employeeReports },
      { label: 'Sổ doanh thu', href: appRoutes.revenueReports },
      { label: 'Sổ thu chi', href: appRoutes.cashflow },
      { label: 'Đối soát tiền', href: appRoutes.cashReconciliation },
    ],
  },
  {
    label: 'Nhân viên',
    icon: Users,
    items: [
      { label: 'Danh sách', href: appRoutes.staffs, icon: UserRound },
      { label: 'Lịch làm', href: appRoutes.staffSchedule, icon: CalendarDays },
      { label: 'Phân ca và chấm công', href: appRoutes.staffWorkforce, icon: ClipboardList },
      { label: 'Ngày lễ', href: appRoutes.staffHolidays, icon: CalendarDays },
      { label: 'Phân quyền', href: appRoutes.staffRoles, icon: ShieldCheck },
    ],
  },
  {
    label: 'Hàng hóa',
    icon: Package,
    sectionLabel: 'Quản lý bán hàng',
    items: [
      { label: 'Danh sách', href: appRoutes.productsList, icon: Boxes },
      { label: 'Combo', href: appRoutes.combos, icon: Package },
      { label: 'Danh mục', href: appRoutes.categories, icon: Tags },
      { label: 'Thương hiệu', href: appRoutes.brands, icon: Tags },
    ],
  },
  {
    label: 'Giao dịch',
    icon: ArrowLeftRight,
    items: [
      { label: 'Nhà cung cấp', href: appRoutes.exchangeSuppliers, icon: Truck },
      { label: 'Tạo đơn nhập/YCSX', href: appRoutes.createImportOrder, icon: PlusSquare },
      { label: 'Danh sách đơn nhập', href: appRoutes.importOrders, icon: ClipboardList },
      { label: 'Chuyển kho', href: appRoutes.stockTransfers, icon: ArrowLeftRight },
      { label: 'Điều chỉnh tồn kho', href: appRoutes.stockAdjustments, icon: Package },
    ],
  },
  {
    label: 'Đơn hàng',
    icon: ClipboardList,
    items: [
      { label: 'Tạo đơn hàng', href: appRoutes.createOrder, icon: PlusSquare },
      { label: 'Danh sách đơn', href: appRoutes.orders, icon: ClipboardList },
      { label: 'Báo giá', href: appRoutes.quotations, icon: ClipboardList },
      { label: 'Hoàn hàng', href: appRoutes.orderReturns, icon: ArrowLeftRight },
      { label: 'Hóa đơn', href: appRoutes.invoices, icon: Receipt },
    ],
  },
  {
    label: 'Vận hành',
    icon: Package,
    items: [
      { label: 'Đóng đơn', href: appRoutes.fulfillments, icon: Package },
      { label: 'Giao hàng', href: appRoutes.shipments, icon: Send },
    ],
  },
  {
    label: '',
    collapsible: false,
    items: [{ label: 'Đơn giao của tôi', href: appRoutes.shipper, icon: Truck }],
  },
  {
    label: 'Két tiền',
    icon: Vault,
    items: [
      { label: 'Hôm nay', href: appRoutes.cashDrawersToday },
      { label: 'Lịch sử', href: appRoutes.cashDrawersHistory },
    ],
  },
  {
    label: 'CRM',
    collapsible: false,
    items: [
      { label: 'Khách hàng', href: appRoutes.customers, icon: Users },
      { label: 'Nhóm khách hàng', href: appRoutes.crmCustomerGroups, icon: Users },
      { label: 'Chức vụ liên hệ', href: appRoutes.crmPositions, icon: UserRound },
      { label: 'Khuyến mãi', href: appRoutes.promotions, icon: Ticket },
    ],
  },
  {
    label: 'CSKH',
    collapsible: false,
    items: [{ label: 'Phản ánh', href: appRoutes.tickets, icon: Ticket }],
  },
];
