import type { Metadata } from 'next';
import Link from 'next/link';
import {
  ArrowRight,
  BarChart3,
  Box,
  CreditCard,
  Menu,
  Moon,
  Package,
  Play,
  RefreshCw,
  ShoppingCart,
  Sparkles,
  Star,
  TrendingUp,
  Warehouse,
  Zap,
} from 'lucide-react';

import { appRoutes } from '@/lib/routes';
import { PricingSection } from '@/features/billing/pricing-section';

import styles from './landing.module.css';

export const metadata: Metadata = {
  title: 'Quản lý chuỗi cửa hàng',
  description: 'DH Kiot giúp quản lý bán hàng, tồn kho và vận hành chuỗi cửa hàng.',
};

const features = [
  {
    icon: Box,
    title: 'Quản lý sản phẩm',
    description: 'Thông số thương hiệu, nhà cung cấp, bảo hành, VAT, giá mua/giá bán đầy đủ.',
  },
  {
    icon: RefreshCw,
    title: 'Quản lý tồn kho',
    description:
      'Theo dõi tồn kho thực tế chi nhánh & kho tổng thời gian thực sau nhập/xuất hoặc bán hàng.',
  },
  {
    icon: Zap,
    title: 'Bán hàng & POS',
    description: 'POS quầy bán hàng tạo đơn nhanh, tính khuyến mãi, VAT & thanh toán linh hoạt.',
  },
  {
    icon: Warehouse,
    title: 'Nhập xuất kho',
    description:
      'Theo dõi đơn nhập nhà cung cấp, xuất kho chi nhánh, chuyển kho và trạng thái đơn.',
  },
  {
    icon: CreditCard,
    title: 'Quản lý gói dịch vụ',
    description:
      'Đăng ký các gói dịch vụ theo tháng/năm, thanh toán subscription và lịch sử đăng ký.',
  },
];

export default function LandingPage() {
  return (
    <main className={styles.page}>
      <header className={styles.header}>
        <nav className={styles.nav} aria-label="Điều hướng chính">
          <a className={styles.logo} href="#trang-chu" aria-label="DH Kiot - Trang chủ">
            <ShoppingCart size={29} strokeWidth={1.7} />
            <span>DH Kiot</span>
          </a>

          <div className={styles.navLinks}>
            <a href="#trang-chu">Trang chủ</a>
            <a href="#tinh-nang">Tính năng</a>
            <a href="#giai-phap">Giải pháp</a>
            <a href="#bang-gia">Bảng giá</a>
            <a href="#hoi-dap">Hỏi đáp</a>
            <a href="#lien-he">Liên hệ</a>
          </div>

          <div className={styles.navActions}>
            <span className={styles.moon} aria-label="Giao diện sáng">
              <Moon size={17} />
            </span>
            <Link href={appRoutes.login}>Đăng nhập</Link>
            <Link className={styles.primarySmall} href={appRoutes.register}>
              Bắt đầu ngay
            </Link>
          </div>
          <a className={styles.mobileMenu} href="#tinh-nang" aria-label="Xem tính năng">
            <Menu size={24} />
          </a>
        </nav>
      </header>

      <section className={styles.hero} id="trang-chu">
        <div className={styles.heroGlow} />
        <a className={styles.eyebrow} href="#tinh-nang">
          <Star size={13} fill="currentColor" />
          DH Kiot - Giải pháp Quản lý Chuỗi Cửa hàng thế hệ mới
          <ArrowRight size={14} />
        </a>
        <h1>Thiết lập chuỗi cửa hàng nhanh gọn, chi phí tối ưu</h1>
        <p className={styles.heroDescription}>
          Đồng bộ hóa bán hàng POS, quản lý tồn kho real-time giữa các chi nhánh. Tích hợp AI phân
          tích sản phẩm trend, báo cáo lãi lỗ và đưa ra lời khuyên nhập hàng thông minh.
        </p>
        <div className={styles.heroActions}>
          <Link className={styles.primaryButton} href={appRoutes.register}>
            Bắt đầu dùng thử <ArrowRight size={18} />
          </Link>
          <a className={styles.secondaryButton} href="#tinh-nang">
            <Play size={17} /> Khám phá tính năng
          </a>
        </div>

        <div className={styles.heroVisual} aria-label="Minh họa màn hình quản lý bán hàng DH Kiot">
          <div className={styles.visualBackdrop}>
            <div className={styles.shelf} />
            <div className={styles.shelf} />
          </div>
          <div className={styles.posScreen}>
            <div className={styles.posTop}>
              <span>☰ &nbsp; POS</span>
              <span>Chi nhánh trung tâm &nbsp; ●</span>
            </div>
            <div className={styles.posBody}>
              <div className={styles.posSidebar}>
                <span>⌂</span>
                <span>▣</span>
                <span>▤</span>
                <span>◫</span>
              </div>
              <div className={styles.posContent}>
                <div className={styles.posHeading}>
                  Tổng quan bán hàng <span>Hôm nay ▾</span>
                </div>
                <div className={styles.posStats}>
                  <div>
                    Doanh thu<strong>135,5 tr</strong>
                  </div>
                  <div>
                    Đơn hàng<strong>2.340</strong>
                  </div>
                  <div>
                    Tồn kho<strong>1.528</strong>
                  </div>
                </div>
                <div className={styles.posChart}>
                  <i />
                  <i />
                  <i />
                  <i />
                  <i />
                  <i />
                  <i />
                  <i />
                  <i />
                  <i />
                  <i />
                  <i />
                </div>
                <div className={styles.posBars}>
                  <span />
                  <span />
                  <span />
                </div>
              </div>
            </div>
          </div>
          <div className={styles.inventoryCard}>
            <Package size={36} />
            <span>INVENTORY</span>
            <strong>98</strong>
            <small>Đang hoạt động</small>
          </div>
        </div>
      </section>

      <section className={styles.metrics} id="giai-phap" aria-label="DH Kiot qua những con số">
        <div>
          <span>
            <Package size={22} />
          </span>
          <strong>1,500+</strong>
          <b>Cửa hàng</b>
          <p>Tin dùng và đồng bộ cùng DH Kiot</p>
        </div>
        <div>
          <span>
            <TrendingUp size={22} />
          </span>
          <strong>10M+</strong>
          <b>Giao dịch</b>
          <p>Xử lý mượt mà mỗi tháng</p>
        </div>
        <div>
          <span>
            <BarChart3 size={22} />
          </span>
          <strong>99.9%</strong>
          <b>Uptime POS</b>
          <p>Bán hàng ổn định 24/7</p>
        </div>
        <div>
          <span>
            <Star size={22} />
          </span>
          <strong>4.9/5</strong>
          <b>Hài lòng</b>
          <p>Đánh giá từ khách hàng</p>
        </div>
      </section>

      <section className={styles.features} id="tinh-nang">
        <div className={styles.sectionIntro}>
          <span className={styles.sectionPill}>Hệ sinh thái tính năng</span>
          <h2>Đầy đủ mọi module cần thiết để quản trị chuỗi cửa hàng</h2>
          <p>
            DH Kiot tích hợp sẵn các công cụ quản lý bán lẻ mạnh mẽ giúp bạn kiểm soát toàn bộ chuỗi
            cửa hàng chỉ trên một nền tảng duy nhất.
          </p>
        </div>
        <div className={styles.featureLayout}>
          <div
            className={styles.warehouseVisual}
            role="img"
            aria-label="Minh họa hoạt động quản lý kho hàng"
          >
            <div className={styles.warehouseRack}>
              <span />
              <span />
              <span />
              <span />
              <span />
              <span />
              <span />
              <span />
              <span />
            </div>
            <div className={styles.warehousePerson}>
              <div />
              <span />
            </div>
            <div className={styles.warehouseFade} />
          </div>
          <div className={styles.featureContent}>
            <h3>Quản lý vận hành & tồn kho thời gian thực</h3>
            <p>
              Tối ưu hóa các quy trình cốt lõi tại cửa hàng. Mọi giao dịch nhập, xuất, bán hàng đều
              được tự động đồng bộ hóa kho tức thì.
            </p>
            <div className={styles.featureGrid}>
              {features.map(({ icon: Icon, title, description }) => (
                <div className={styles.featureItem} key={title}>
                  <Icon size={20} />
                  <div>
                    <h4>{title}</h4>
                    <p>{description}</p>
                  </div>
                </div>
              ))}
            </div>
            <Link className={styles.primaryButton} href={appRoutes.register}>
              Dùng thử ngay <ArrowRight size={18} />
            </Link>
          </div>
        </div>
      </section>

      <PricingSection />
      <section className={styles.closing}>
        <Sparkles size={24} />
        <h2>Sẵn sàng quản lý chuỗi cửa hàng hiệu quả hơn?</h2>
        <p>Bắt đầu với DH Kiot và khám phá các công cụ phù hợp với doanh nghiệp của bạn.</p>
        <Link className={styles.primaryButton} href={appRoutes.register}>
          Bắt đầu dùng thử <ArrowRight size={18} />
        </Link>
      </section>
      <footer className={styles.footer} id="lien-he">
        <span>DH Kiot</span>
        <a id="hoi-dap" href="mailto:contact@ikiot.io.vn">
          Liên hệ & hỗ trợ
        </a>
      </footer>
    </main>
  );
}
