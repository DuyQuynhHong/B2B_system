import {
  CalendarDays,
  CircleCheck,
  CircleX,
  Image,
  MessageSquare,
  UserRound,
  Warehouse,
} from 'lucide-react';

import {
  adjustmentStatuses,
  dateLabel,
  delta,
  locationLabel,
  locationTypeLabel,
  quantity,
  type Adjustment,
  type AdjustmentAction,
  type AdjustmentDetail,
  type AdjustmentUpdate,
} from './adjustment-data';
import { AdjustmentEditor } from './adjustment-editor';
import styles from './adjustments.module.css';

interface AdjustmentDetailsProps {
  record: Adjustment;
  detail?: AdjustmentDetail;
  detailError?: string;
  actionError?: string;
  pending: boolean;
  permissions: readonly string[];
  onAction: (action: AdjustmentAction) => void;
  onSave: (update: AdjustmentUpdate) => void;
}

export function AdjustmentBadge({ status }: { status: Adjustment['status'] }) {
  return (
    <span className={styles.badge} data-status={status}>
      {adjustmentStatuses[status]}
    </span>
  );
}

export function AdjustmentDelta({ value }: { value: string | number }) {
  return (
    <span className={styles.delta} data-sign={Math.sign(Number(value))}>
      {delta(value)}
    </span>
  );
}

export function AdjustmentDetails({
  record,
  detail,
  detailError,
  actionError,
  pending,
  permissions,
  onAction,
  onSave,
}: AdjustmentDetailsProps) {
  const creator = detail?.creator;
  const canEdit = record.status === 'DRAFT' && permissions.includes('stock-adjustments.write');
  const canApprove =
    record.status === 'DRAFT' &&
    permissions.includes('stock-adjustments.confirm') &&
    permissions.includes('stock-adjustments.post');
  const canPost = record.status === 'CONFIRMED' && permissions.includes('stock-adjustments.post');
  const canCancel =
    (record.status === 'DRAFT' || record.status === 'CONFIRMED') &&
    permissions.includes('stock-adjustments.cancel');

  return (
    <section aria-label={`Chi tiết phiếu ${record.code}`} className={styles.detail}>
      <header className={styles.detailHeading}>
        <div className={styles.badges}>
          <small>Đang xem</small>
          <strong>#{record.code}</strong>
          <AdjustmentBadge status={record.status} />
        </div>
        <h2>Điều chỉnh tồn kho - {record.locationName ?? '—'}</h2>
        <p>{locationTypeLabel(record.locationType)}</p>
      </header>
      {detailError ? (
        <p className={styles.error} role="alert">
          {detailError}
        </p>
      ) : null}
      {!detail && !detailError ? (
        <p className={styles.empty} role="status">
          Đang tải chi tiết…
        </p>
      ) : null}
      {detail ? (
        <>
          <dl className={styles.metadata}>
            <div>
              <dt>
                <Warehouse aria-hidden="true" /> Kho / Chi nhánh
              </dt>
              <dd>{locationLabel(record)}</dd>
            </div>
            <div>
              <dt>
                <UserRound aria-hidden="true" /> Người thực hiện
              </dt>
              <dd>
                {creator?.fullName || creator?.username || '—'}
                {creator?.phone ? ` · ${creator.phone}` : ''}
              </dd>
            </div>
            <div>
              <dt>
                <CalendarDays aria-hidden="true" /> Ngày tạo
              </dt>
              <dd>{dateLabel(record.createdAt, true)}</dd>
            </div>
          </dl>
          {detail.confirmedAt ? (
            <div className={styles.approval}>
              <small>Duyệt</small>
              {detail.approver ? (
                <strong>{detail.approver.fullName || detail.approver.username}</strong>
              ) : null}
              <small>{dateLabel(detail.confirmedAt, true)}</small>
            </div>
          ) : null}
          <div className={styles.note}>
            <small>
              <MessageSquare aria-hidden="true" size={14} /> Ghi chú đơn
            </small>
            <p>{record.reason.trim() || 'Không có ghi chú đơn'}</p>
          </div>
          {canEdit ? (
            <AdjustmentEditor
              detail={detail}
              key={`${detail.id}:${detail.version}`}
              onApprove={canApprove ? () => onAction('approve') : undefined}
              onCancel={canCancel ? () => onAction('cancel') : undefined}
              onSave={onSave}
              pending={pending}
              warehouseId={record.warehouseId}
            />
          ) : (
            <div className={styles.itemTable}>
              <table>
                <thead>
                  <tr>
                    <th scope="col">Hàng hóa</th>
                    <th scope="col">Tồn HT</th>
                    <th scope="col">Tồn thực tế</th>
                    <th scope="col">Chênh lệch</th>
                    <th scope="col">Ghi chú dòng</th>
                  </tr>
                </thead>
                <tbody>
                  {detail.items.map((item) => (
                    <tr key={item.id}>
                      <td>
                        <div className={styles.product}>
                          <span>
                            <Image aria-hidden="true" size={17} />
                          </span>
                          <div>
                            <strong>{item.product?.name ?? 'Hàng hóa'}</strong>
                            {item.product?.sku ? <small>SKU: {item.product.sku}</small> : null}
                          </div>
                        </div>
                      </td>
                      <td>{quantity(item.systemQuantity)}</td>
                      <td>{quantity(item.actualQuantity)}</td>
                      <td>
                        <AdjustmentDelta
                          value={
                            item.difference ??
                            Number(item.actualQuantity) - Number(item.systemQuantity)
                          }
                        />
                      </td>
                      <td>{item.note || '–'}</td>
                    </tr>
                  ))}
                  {!detail.items.length ? (
                    <tr>
                      <td className={styles.empty} colSpan={5}>
                        Phiếu chưa có hàng hóa.
                      </td>
                    </tr>
                  ) : null}
                </tbody>
                <tfoot>
                  <tr>
                    <th colSpan={3} scope="row">
                      Tổng thay đổi
                    </th>
                    <td>
                      <AdjustmentDelta value={record.totalDifference} />
                    </td>
                    <td />
                  </tr>
                </tfoot>
              </table>
            </div>
          )}
          {record.status === 'POSTED' ? (
            <p className={styles.success}>Tồn kho đã được điều chỉnh thành công.</p>
          ) : null}
          {actionError ? (
            <p className={styles.error} role="alert">
              {actionError}
            </p>
          ) : null}
          {!canEdit && (canApprove || canPost || canCancel) ? (
            <div className={styles.reviewActions}>
              {canApprove || canPost ? (
                <button
                  className={styles.primary}
                  disabled={pending || !detail.items.length}
                  onClick={() => onAction(canApprove ? 'approve' : 'post')}
                  type="button"
                >
                  <CircleCheck aria-hidden="true" size={16} />
                  Duyệt điều chỉnh
                </button>
              ) : null}
              {canCancel ? (
                <button
                  className={styles.secondary}
                  disabled={pending}
                  onClick={() => onAction('cancel')}
                  type="button"
                >
                  <CircleX aria-hidden="true" size={16} />
                  Hủy phiếu
                </button>
              ) : null}
            </div>
          ) : null}
        </>
      ) : null}
    </section>
  );
}
