'use client';

import { Pencil, Power } from 'lucide-react';
import Link from 'next/link';
import { useWorkspaceLocationFilters } from '@/features/workspace/workspace-location.store';
import { DetailTableRow } from '@/components/ui/detail-table-row';
import { useState } from 'react';

import { PaginationFooter } from '@/components/ui/pagination-footer';
import { appRoutes } from '@/lib/routes';

import {
  usePromotionDetailQuery,
  usePromotionUsageQuery,
  useSetPromotionActiveMutation,
} from '../promotions.queries';
import type { Promotion, PromotionDetail } from '../promotions.types';

const historyPageSize = 10;
const dateTime = new Intl.DateTimeFormat('vi-VN', {
  dateStyle: 'short',
  timeStyle: 'short',
  timeZone: 'Asia/Ho_Chi_Minh',
});
const numberFormat = new Intl.NumberFormat('vi-VN', { maximumFractionDigits: 4 });

function money(amount: string, currency = 'VND') {
  return `${numberFormat.format(Number(amount))} ${currency === 'VND' ? 'đ' : currency}`;
}

function promotionFacts(promotion: PromotionDetail) {
  const percentage = promotion.discountType === 'PERCENTAGE';
  const scope = { ALL: 'Tất cả sản phẩm', CATEGORY: 'Theo danh mục', PRODUCT: 'Theo sản phẩm' };

  return [
    ['Loại giảm giá', percentage ? 'Giảm theo %' : 'Giảm theo số tiền'],
    [
      'Giá trị giảm',
      percentage
        ? `${numberFormat.format(Number(promotion.discountValue))}%`
        : money(promotion.discountValue),
    ],
    [
      'Mức giảm tối đa',
      percentage
        ? promotion.maxDiscountAmount === null
          ? 'Không giới hạn'
          : money(promotion.maxDiscountAmount)
        : '—',
    ],
    ['Giá trị đơn tối thiểu', money(promotion.minOrderAmount)],
    ['Phạm vi áp dụng', scope[promotion.scope]],
    ['Cộng dồn', promotion.allowStacking ? 'Có' : 'Không'],
    [
      'Thời gian áp dụng',
      `${dateTime.format(new Date(promotion.startAt))} – ${dateTime.format(new Date(promotion.endAt))}`,
    ],
    ['Giới hạn lượt dùng', promotion.usageLimit ?? 'Không giới hạn'],
    ['Giới hạn / khách hàng', promotion.perCustomerLimit ?? 'Không giới hạn'],
    ['Chi nhánh áp dụng', promotion.branchNames.join(', ') || 'Toàn hệ thống'],
    ...(promotion.targetNames.length
      ? [
          [
            promotion.scope === 'CATEGORY' ? 'Danh mục' : 'Sản phẩm',
            promotion.targetNames.join(', '),
          ],
        ]
      : []),
    ...(promotion.description ? [['Mô tả', promotion.description]] : []),
  ];
}

export function PromotionDetails({
  promotion,
  permissions,
  onEdit,
}: {
  promotion: Promotion;
  permissions: string[];
  onEdit: (promotion: PromotionDetail) => void;
}) {
  const [showUsage, setShowUsage] = useState(false);
  const [page, setPage] = useState(1);
  const detail = usePromotionDetailQuery(promotion.id);
  const usage = usePromotionUsageQuery(promotion.id, page, historyPageSize, showUsage);
  const status = useSetPromotionActiveMutation();
  const { branchId } = useWorkspaceLocationFilters();
  const displayed = detail.data;
  const active = displayed?.status === 'ACTIVE';
  const editableHere =
    !branchId || (displayed?.branchIds.length === 1 && displayed.branchIds[0] === branchId);
  const canEdit = editableHere && permissions.includes('promotions.write');
  const canSetStatus =
    editableHere && permissions.includes(active ? 'promotions.deactivate' : 'promotions.activate');
  const count = usage.data?.meta.total ?? promotion.usageCount;

  return (
    <section aria-label={`Chi tiết ${promotion.name}`} className="promotion-details">
      <div className="promotion-detail-tabs" role="group" aria-label="Nội dung chi tiết">
        <button aria-pressed={!showUsage} onClick={() => setShowUsage(false)} type="button">
          Thông tin
        </button>
        <button aria-pressed={showUsage} onClick={() => setShowUsage(true)} type="button">
          Lịch sử sử dụng{' '}
          <span className="promotion-usage-count">{numberFormat.format(count)}</span>
        </button>
      </div>

      {showUsage ? (
        <div>
          {usage.isPending ? (
            <p className="promotion-detail-message" role="status">
              Đang tải lịch sử sử dụng…
            </p>
          ) : null}
          {usage.isError ? (
            <div className="promotion-detail-message" role="alert">
              {usage.error.message}{' '}
              <button className="btn" onClick={() => void usage.refetch()} type="button">
                Thử lại
              </button>
            </div>
          ) : null}
          {usage.data?.meta.total === 0 ? (
            <p className="promotion-detail-message">Chưa có lượt sử dụng nào</p>
          ) : null}
          {usage.data?.meta.total ? (
            <>
              <div className="promotion-history-scroll">
                <table className="promotion-history">
                  <thead>
                    <tr>
                      <th scope="col">Mã đơn</th>
                      <th scope="col">Thời gian</th>
                      <th scope="col">Khách hàng</th>
                      <th scope="col">Chi nhánh</th>
                      <th scope="col">Tổng tiền đơn</th>
                    </tr>
                  </thead>
                  <tbody>
                    {usage.data.data.map((entry) => (
                      <DetailTableRow
                        href={
                          permissions.includes('orders.read')
                            ? appRoutes.orderDetail(entry.orderId)
                            : undefined
                        }
                        key={entry.orderId}
                      >
                        <td>
                          {permissions.includes('orders.read') ? (
                            <Link href={appRoutes.orderDetail(entry.orderId)}>
                              {entry.orderCode}
                            </Link>
                          ) : (
                            entry.orderCode
                          )}
                        </td>
                        <td>{dateTime.format(new Date(entry.usedAt))}</td>
                        <td>{entry.customerName ?? 'Khách lẻ'}</td>
                        <td>{entry.branchName}</td>
                        <td>{money(entry.totalAmount, entry.currency)}</td>
                      </DetailTableRow>
                    ))}
                  </tbody>
                </table>
              </div>
              {usage.data.meta.totalPages > 1 ? (
                <PaginationFooter
                  inline
                  isLoading={usage.isFetching}
                  page={page}
                  pageSize={historyPageSize}
                  setPage={setPage}
                  total={usage.data.meta.total}
                  totalPages={usage.data.meta.totalPages}
                  totalLabel="lượt sử dụng"
                />
              ) : null}
            </>
          ) : null}
        </div>
      ) : (
        <div>
          {detail.isPending ? (
            <p className="promotion-detail-message" role="status">
              Đang tải thông tin khuyến mãi…
            </p>
          ) : null}
          {detail.isError ? (
            <div className="promotion-detail-message" role="alert">
              {detail.error.message}{' '}
              <button className="btn" onClick={() => void detail.refetch()} type="button">
                Thử lại
              </button>
            </div>
          ) : null}
          {displayed ? (
            <>
              <dl className="promotion-detail-facts">
                {promotionFacts(displayed).map(([label, value]) => (
                  <div key={label}>
                    <dt>{label}</dt>
                    <dd>{value}</dd>
                  </div>
                ))}
              </dl>
              {status.isError ? (
                <p className="promotion-field-error" role="alert">
                  {status.error.message}
                </p>
              ) : null}
              {canSetStatus || canEdit ? (
                <footer className="promotion-detail-actions">
                  {canSetStatus ? (
                    <button
                      className={active ? 'btn promotion-disable-button' : 'btn'}
                      disabled={status.isPending}
                      onClick={() => status.mutate({ id: displayed.id, active: !active })}
                      type="button"
                    >
                      <Power aria-hidden size={15} /> {active ? 'Tắt' : 'Bật'}
                    </button>
                  ) : null}
                  {canEdit ? (
                    <button
                      className="btn btn-primary promotion-edit-button"
                      onClick={() => onEdit(displayed)}
                      type="button"
                    >
                      <Pencil aria-hidden size={15} /> Chỉnh sửa
                    </button>
                  ) : null}
                </footer>
              ) : null}
            </>
          ) : null}
        </div>
      )}
    </section>
  );
}
