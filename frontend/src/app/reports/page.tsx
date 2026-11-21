'use client';

import {
  BarChart3,
  CalendarDays,
  ChevronDown,
  FileSpreadsheet,
  RefreshCw,
  Scale,
} from 'lucide-react';
import { useState, type ReactNode } from 'react';

import { ProtectedAuthShell } from '@/features/auth/components/protected-auth-shell';
import { DropdownFilter } from '@/components/ui/dropdown-filter';
import { useMockApiQuery } from '@/lib/mock-api/use-mock-api';
import { apiEndpoints } from '@/lib/api/endpoints';

interface ReportsData {
  analysisPeriods: [string, string, string][];
}

const tabs = [
  'Kết quả bán hàng',
  'Theo thời gian',
  'Theo hàng hóa',
  'Theo nhân viên',
  'Theo khách hàng',
  'Đơn hàng',
  'Thu chi',
  'Tồn kho',
  'Phân tích',
];

const reportPeriods = [
  { label: '7 ngày qua', range: '14/11/2026 – 20/11/2026' },
  { label: '30 ngày qua', range: '22/10/2026 – 20/11/2026' },
  { label: '90 ngày qua', range: '23/08/2026 – 20/11/2026' },
  { label: 'Tháng này', range: '01/11/2026 – 20/11/2026' },
  { label: 'Tháng trước', range: '01/10/2026 – 31/10/2026' },
  { label: 'Năm nay', range: '01/01/2026 – 20/11/2026' },
  { label: '12 tháng qua', range: '21/11/2025 – 20/11/2026' },
];

export default function ReportsPage() {
  const reportsQuery = useMockApiQuery<ReportsData>(
    ['reports', 'sales'],
    apiEndpoints.mock.reports,
  );
  const [tab, setTab] = useState(tabs[0]);
  const [period, setPeriod] = useState(reportPeriods[1]);
  const [periodOpen, setPeriodOpen] = useState(false);
  const activeTab = tab;

  return (
    <ProtectedAuthShell description="" hidePageHeading title="Báo cáo">
      <div className="ikiot-inner-page">
        <div className="ikiot-breadcrumb">
          Trang chủ <span>›</span> Báo cáo
        </div>
        <div className="ikiot-page-heading">
          <div>
            <h1>Báo cáo</h1>
            <p>Số liệu bán hàng, thu chi và tồn kho theo kỳ; mỗi bảng có trong file xuất Excel</p>
          </div>
          <div className="ikiot-heading-actions">
            <button className="btn" type="button">
              <BarChart3 />
              Sổ doanh thu
            </button>
            <button className="btn" type="button">
              <Scale />
              Đối soát tiền
            </button>
          </div>
        </div>
        <div className="ikiot-report-controls">
          <span>
            <CalendarDays />
            Kỳ báo cáo: <strong>{period.range}</strong>
          </span>
          <div>
            <button className="btn" type="button">
              <FileSpreadsheet />
              Xuất Excel <ChevronDown />
            </button>
            <DropdownFilter
              onChange={(label) => {
                const nextPeriod = reportPeriods.find((option) => option.label === label);

                if (nextPeriod) {
                  setPeriod(nextPeriod);
                }

                setPeriodOpen(false);
              }}
              onToggle={() => setPeriodOpen((open) => !open)}
              open={periodOpen}
              options={reportPeriods.map((option) => option.label)}
              triggerClassName="btn"
              value={period.label}
            />
            <button className="icon-button" type="button">
              <RefreshCw />
            </button>
          </div>
        </div>
        <div className="ikiot-report-tabs">
          {tabs.map((item) => (
            <button
              className={item === activeTab ? 'is-active' : ''}
              key={item}
              onClick={() => setTab(item)}
              type="button"
            >
              {item}
            </button>
          ))}
        </div>
        {renderReport(activeTab, tabs, reportsQuery.data?.analysisPeriods ?? [])}
      </div>
    </ProtectedAuthShell>
  );
}

function ReportCard({
  children,
  description,
  title,
}: {
  children: ReactNode;
  description: string;
  title: string;
}) {
  return (
    <section className="ikiot-report-card">
      <h2>{title}</h2>
      <p>{description}</p>
      {children}
    </section>
  );
}

function ReportTable({ children }: { children: ReactNode }) {
  return (
    <div className="ikiot-report-table-wrap">
      <table className="ikiot-report-table">{children}</table>
    </div>
  );
}

function Empty({ children = 'Không có số liệu trong kỳ' }: { children?: string }) {
  return <div className="ikiot-report-empty">{children}</div>;
}

function StaffReport() {
  return (
    <ReportCard
      description="Doanh thu thuần theo người phụ trách đơn (đơn quầy tính cho người lên đơn)"
      title="Doanh thu theo nhân viên"
    >
      <div className="ikiot-report-extra-filter">
        <button className="ikiot-filter" type="button">
          Người phụ trách <ChevronDown />
        </button>
      </div>
      <ReportTable>
        <thead>
          <tr>
            <th>STT</th>
            <th>Nhân viên</th>
            <th>Số đơn</th>
            <th>Doanh thu thuần</th>
            <th>Giá trị đơn TB</th>
            <th>Tỷ trọng</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <td colSpan={6}>
              <Empty>Không có số liệu trong kỳ</Empty>
            </td>
          </tr>
        </tbody>
      </ReportTable>
    </ReportCard>
  );
}

function AnalysisReport({ periods }: { periods: [string, string, string][] }) {
  return (
    <>
      <ReportCard
        description="Doanh thu thuần theo ngày hoàn thành, đã trừ hàng trả. Mỗi mốc được so với cùng khoảng thời gian đã trôi qua của kỳ trước"
        title="So sánh doanh thu thuần theo mốc thời gian"
      >
        <div className="ikiot-analysis-periods">
          {periods.map(([label, current, previous]) => (
            <article className="ikiot-analysis-period" key={label}>
              <div>
                <strong>{label}</strong>
                <span>− Mới</span>
              </div>
              <b>0 ₫</b>
              <small>0 đơn · TB 0 ₫</small>
              <p>
                {label} <em>{current}</em>
              </p>
              <hr />
              <p>{previous}</p>
              <hr />
            </article>
          ))}
        </div>
      </ReportCard>
      <ReportCard
        description="Doanh thu theo thứ trong tuần và giờ trong ngày"
        title="Khung giờ bán chạy"
      >
        <div className="ikiot-analysis-empty">Chưa có dữ liệu bán hàng trong kỳ này</div>
      </ReportCard>
    </>
  );
}

function renderReport(tab: string, tabs: string[], analysisPeriods: [string, string, string][]) {
  if (tab === tabs[3]) {
    return <StaffReport />;
  }

  if (tab === tabs[8]) {
    return <AnalysisReport periods={analysisPeriods} />;
  }

  if (tab === 'Kết quả bán hàng') {
    return (
      <ReportCard
        description="Doanh thu, giá vốn và lợi nhuận gộp của kỳ này, so với khoảng cùng độ dài ngay trước đó"
        title="Kết quả bán hàng"
      >
        <ReportTable>
          <thead>
            <tr>
              <th>Chỉ tiêu</th>
              <th>Kỳ này (22/10/2026 – 20/11/2026)</th>
              <th>Kỳ trước (22/09/2026 – 21/10/2026)</th>
              <th>Chênh lệch</th>
              <th>% thay đổi</th>
            </tr>
          </thead>
          <tbody>
            {[
              'Doanh thu bán hàng',
              'Hàng bán bị trả lại',
              'Thu nhập khác',
              'Doanh thu thuần',
              'Giá vốn hàng bán',
              'Chi phí vận chuyển thực',
              'Phí sàn',
              'Lợi nhuận gộp',
              'Tỷ suất lợi nhuận gộp',
              'Số đơn hoàn tất',
              'Số đơn có hàng trả',
            ].map((row) => (
              <tr
                className={row === 'Doanh thu thuần' || row === 'Lợi nhuận gộp' ? 'is-total' : ''}
                key={row}
              >
                <td>{row}</td>
                <td>{row === 'Tỷ suất lợi nhuận gộp' ? '0%' : '0 ₫'}</td>
                <td>{row === 'Tỷ suất lợi nhuận gộp' ? '0%' : '0 ₫'}</td>
                <td>{row === 'Tỷ suất lợi nhuận gộp' ? '0%' : '0 ₫'}</td>
                <td>-</td>
              </tr>
            ))}
          </tbody>
        </ReportTable>
      </ReportCard>
    );
  }

  if (tab === 'Theo thời gian') {
    return (
      <ReportCard
        description="Số đơn hoàn tất, hàng trả và doanh thu thuần của từng mốc trong kỳ"
        title="Doanh thu theo ngày"
      >
        <ReportTable>
          <thead>
            <tr>
              <th>Ngày</th>
              <th>Số đơn</th>
              <th>Hàng trả</th>
              <th>Doanh thu thuần</th>
              <th>Giá trị đơn TB</th>
            </tr>
          </thead>
          <tbody>
            {[
              '22/10/2026',
              '23/10/2026',
              '24/10/2026',
              '25/10/2026',
              '26/10/2026',
              '27/10/2026',
              '28/10/2026',
              '29/10/2026',
              '30/10/2026',
              '31/10/2026',
              '01/11/2026',
            ].map((date) => (
              <tr key={date}>
                <td>{date}</td>
                <td>0</td>
                <td>0 ₫</td>
                <td>0 ₫</td>
                <td>-</td>
              </tr>
            ))}
          </tbody>
        </ReportTable>
      </ReportCard>
    );
  }

  if (tab === 'Theo hàng hóa') {
    return (
      <ReportCard
        description="Số lượng và tiền hàng bán ra của từng mặt hàng trong kỳ, đã trừ hàng trả; xếp theo doanh thu"
        title="Doanh thu theo hàng hóa"
      >
        <ReportTable>
          <thead>
            <tr>
              <th>STT</th>
              <th>Hàng hóa</th>
              <th>Số lượng bán</th>
              <th>Doanh thu</th>
              <th>Tỷ trọng</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td colSpan={5}>
                <Empty />
              </td>
            </tr>
          </tbody>
        </ReportTable>
        <small>
          Tối đa 50 mặt hàng có doanh thu cao nhất. Món trong combo có dòng riêng với doanh thu 0
          (tiền nằm ở dòng combo).
        </small>
      </ReportCard>
    );
  }

  if (tab === 'Theo nhân viên') {
    return (
      <ReportCard
        description="Doanh thu thuần theo người phụ trách đơn (đơn quầy tính cho người lên đơn)"
        title="Doanh thu theo nhân viên"
      >
        <div className="ikiot-report-extra-filter">
          <button className="ikiot-filter" type="button">
            Người phụ trách <ChevronDown />
          </button>
        </div>
        <ReportTable>
          <thead>
            <tr>
              <th>Nhân viên</th>
              <th>Số đơn</th>
              <th>Doanh thu thuần</th>
              <th>Giá trị đơn TB</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td colSpan={4}>
                <Empty />
              </td>
            </tr>
          </tbody>
        </ReportTable>
      </ReportCard>
    );
  }

  if (tab === 'Theo khách hàng') {
    return (
      <ReportCard
        description="Khách mua nhiều nhất trong kỳ, xếp theo doanh thu thuần; không gồm khách vãng lai"
        title="Doanh thu theo khách hàng"
      >
        <ReportTable>
          <thead>
            <tr>
              <th>STT</th>
              <th>Khách hàng</th>
              <th>Số điện thoại</th>
              <th>Số đơn</th>
              <th>Doanh thu thuần</th>
              <th>Giá trị đơn TB</th>
              <th>Tỷ trọng</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td colSpan={7}>
                <Empty />
              </td>
            </tr>
          </tbody>
        </ReportTable>
        <small>
          Tối đa 50 khách có doanh thu cao nhất; tỷ trọng tính trên tổng của các khách trong bảng.
        </small>
      </ReportCard>
    );
  }

  if (tab === 'Đơn hàng') {
    return (
      <ReportCard
        description="Mọi đơn tạo trong kỳ, gồm cả đơn huỷ và trả hàng"
        title="Đơn hàng theo trạng thái"
      >
        <ReportTable>
          <thead>
            <tr>
              <th>Trạng thái</th>
              <th>Số đơn</th>
              <th>Tỷ lệ</th>
              <th>Giá trị đơn</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td>Đã xác nhận</td>
              <td>1</td>
              <td>100%</td>
              <td>50.000 ₫</td>
            </tr>
            <tr className="is-total">
              <td>Cộng</td>
              <td>1</td>
              <td></td>
              <td>50.000 ₫</td>
            </tr>
          </tbody>
        </ReportTable>
        <small>
          Giá trị đơn là tổng tiền của đơn theo trạng thái hiện tại, không phải doanh thu đã ghi
          nhận.
        </small>
      </ReportCard>
    );
  }

  if (tab === 'Thu chi') {
    return (
      <>
        <ReportCard
          description="Tiền khách trả trong kỳ theo từng phương thức, đã trừ hoàn tiền và tiền thối"
          title="Tiền thực thu theo phương thức thanh toán"
        >
          <ReportTable>
            <thead>
              <tr>
                <th>Phương thức</th>
                <th>Số đơn</th>
                <th>Đã thu</th>
                <th>Đã hoàn</th>
                <th>Tiền thối</th>
                <th>Thực thu</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td colSpan={6}>
                  <Empty />
                </td>
              </tr>
            </tbody>
          </ReportTable>
          <small>Tính theo ngày thu tiền nên có thể khác doanh thu thuần của cùng kỳ.</small>
        </ReportCard>
        <ReportCard
          description="Thu chi bán hàng trong kỳ, theo quỹ và khoản mục"
          title="Thu chi theo quỹ"
        >
          <ReportTable>
            <thead>
              <tr>
                <th>Quỹ</th>
                <th>Khoản mục</th>
                <th>Số giao dịch</th>
                <th>Thu</th>
                <th>Chi</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td colSpan={5}>
                  <Empty />
                </td>
              </tr>
            </tbody>
          </ReportTable>
          <small>
            Chênh lệch thu chi trong kỳ: <strong>0 ₫</strong>
          </small>
        </ReportCard>
      </>
    );
  }

  if (tab === 'Tồn kho') {
    return (
      <>
        <ReportCard
          description="Mức tồn tại thời điểm xem, không theo kỳ báo cáo"
          title="Tổng quan tồn kho"
        >
          <ReportTable>
            <thead>
              <tr>
                <th>Chỉ tiêu</th>
                <th>Giá trị</th>
              </tr>
            </thead>
            <tbody>
              {[
                'Giá trị hàng tồn kho (theo giá vốn)',
                'Tổng số lượng tồn',
                'Số mặt hàng (SKU) đang có tồn',
                'Số mặt hàng hết hàng',
              ].map((row) => (
                <tr key={row}>
                  <td>{row}</td>
                  <td>{row.includes('giá trị') ? '0 ₫' : '0'}</td>
                </tr>
              ))}
            </tbody>
          </ReportTable>
        </ReportCard>
        <ReportCard description="Mặt hàng có tồn từ 10 trở xuống" title="Hàng sắp hết">
          <div className="ikiot-report-extra-filter">
            <button className="ikiot-filter" type="button">
              Ngưỡng tồn kho ≤ <ChevronDown />
            </button>
          </div>
          <ReportTable>
            <thead>
              <tr>
                <th>STT</th>
                <th>Hàng hóa</th>
                <th>Mã hàng</th>
                <th>Vị trí</th>
                <th>Số lượng tồn</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td colSpan={5}>
                  <Empty>Không có mặt hàng sắp hết</Empty>
                </td>
              </tr>
            </tbody>
          </ReportTable>
        </ReportCard>
      </>
    );
  }

  return (
    <ReportCard
      description="Các chỉ số phân tích hoạt động kinh doanh của cửa hàng"
      title="Phân tích"
    >
      <ReportTable>
        <thead>
          <tr>
            <th>Chỉ số</th>
            <th>Giá trị hiện tại</th>
            <th>Kỳ trước</th>
            <th>Thay đổi</th>
            <th>Đánh giá</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <td>Doanh thu bình quân ngày</td>
            <td>0 ₫</td>
            <td>0 ₫</td>
            <td>0%</td>
            <td>-</td>
          </tr>
          <tr>
            <td>Tỷ lệ đơn hoàn thành</td>
            <td>0%</td>
            <td>0%</td>
            <td>0%</td>
            <td>-</td>
          </tr>
        </tbody>
      </ReportTable>
    </ReportCard>
  );
}
