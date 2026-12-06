'use client';

import {
  ArrowRight,
  Box,
  Building2,
  CalendarDays,
  CircleCheck,
  RotateCcw,
  User,
  Warehouse,
  XCircle,
} from 'lucide-react';
import { useState } from 'react';

import { CatalogItemLabel } from '@/features/catalog/catalog-image';
import type { RetailRecord } from '@/features/workspace/retail.api';

import {
  blankTransferLine,
  locationKind,
  moneyText,
  quantityText,
  TransferLineFields,
  transferItemPayload,
  validTransferLines,
  type TransferItemDraft,
  type TransferLine,
  type TransferLocation,
} from './transfer-form';

export const statusText = {
  DRAFT: 'Nháp',
  PREPARING: 'Đang soạn',
  CONFIRMED: 'Đã chốt',
  IN_TRANSIT: 'Đang vận chuyển',
  RECEIVED: 'Đã nhận hàng',
  CANCELLED: 'Đã hủy',
};

export const kindText = { OUTBOUND: 'Xuất kho', INBOUND: 'Xuất kho', RETURN: 'Trả kho' };

export type TransferStatus = keyof typeof statusText;

export type TransferAction = 'open' | 'send' | 'receive' | 'cancel';

export type Transfer = RetailRecord & {
  status: TransferStatus;
  kind: keyof typeof kindText;
  source?: TransferLocation;
  target?: TransferLocation;
  creator?: { fullName: string; phone?: string };
  itemCount: number;
  totalQuantity: string;
  canManageSource: boolean;
  canManageTarget: boolean;
};

export type TransferDetail = Transfer & {
  items: (RetailRecord & { product?: RetailRecord })[];
  returned?: { id: string; code: string } | null;
  events?: { action: string; actor?: { fullName?: string; username?: string } | null }[];
};

export type TransferEdit = { version: number; finalize: boolean; items: TransferItemDraft[] };

const statusColors: Record<TransferStatus, string> = {
  DRAFT: 'border-border text-muted',
  PREPARING: 'border-amber-500/30 bg-amber-500/10 text-amber-700 dark:text-amber-400',
  CONFIRMED: 'border-primary/30 bg-primary/10 text-primary',
  IN_TRANSIT: 'border-primary/30 bg-primary/10 text-primary',
  RECEIVED: 'border-success/30 bg-success/10 text-success',
  CANCELLED: 'border-border text-muted',
};

const dateFormat = new Intl.DateTimeFormat('vi-VN', { dateStyle: 'short', timeStyle: 'short' });

export function transferDate(value: unknown) {
  const date = new Date(String(value ?? ''));

  return Number.isNaN(date.getTime()) ? '—' : dateFormat.format(date);
}

export function TransferStatusBadge({ status }: { status: TransferStatus }) {
  return (
    <span
      className={
        'inline-flex w-fit rounded-full border px-2 py-1 text-xs font-medium whitespace-nowrap ' +
        statusColors[status]
      }
    >
      {statusText[status]}
    </span>
  );
}

function LocationView({ location }: { location?: TransferLocation }) {
  const Icon = location?.type === 'branch' ? Building2 : Warehouse;

  return (
    <div className="grid min-w-0 gap-1">
      <Icon aria-hidden="true" className="size-4 text-muted" />
      <strong className="text-sm wrap-anywhere">{location?.name ?? '—'}</strong>
      {location ? <small className="text-muted">{locationKind(location)}</small> : null}
    </div>
  );
}

function TransferItemTable({ detail }: { detail: TransferDetail }) {
  const isReceived = detail.status === 'RECEIVED';
  const showCost = detail.items.some((line) => line.unitCost != null);
  const total = detail.items.reduce(
    (sum, line) => sum + Number(line.quantity) * Number(line.unitCost ?? 0),
    0,
  );

  return (
    <>
      <div className="relative min-w-0 overflow-x-auto rounded-xl border border-border">
        <table className="data-table w-full min-w-[40rem]">
          <thead>
            <tr>
              <th>Hàng hóa</th>
              <th>SL yêu cầu</th>
              {showCost ? <th>Giá chuyển</th> : null}
              {showCost ? <th>Thành tiền</th> : null}
              {isReceived ? <th>SL thực nhận</th> : null}
              <th>Ghi chú dòng</th>
            </tr>
          </thead>
          <tbody>
            {detail.items.map((line) => (
              <tr key={line.id}>
                <td>
                  <CatalogItemLabel
                    imageUrl={line.product?.imageUrl}
                    name={String(line.product?.name ?? line.productId)}
                    detail={String(line.product?.sku ?? line.product?.code ?? '')}
                  />
                </td>
                <td className="tabular-nums">{quantityText(line.quantity)}</td>
                {showCost ? <td className="tabular-nums">{moneyText(line.unitCost)}</td> : null}
                {showCost ? (
                  <td className="tabular-nums">
                    {moneyText(Number(line.quantity) * Number(line.unitCost ?? 0))}
                  </td>
                ) : null}
                {isReceived ? (
                  <td className="tabular-nums">{quantityText(line.quantity)}</td>
                ) : null}
                <td className="wrap-anywhere text-muted">{String(line.note ?? '—')}</td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr className="border-t border-border font-semibold">
              <td>Tổng cộng</td>
              <td>{quantityText(detail.totalQuantity)}</td>
              {showCost ? <td /> : null}
              {showCost ? <td>{moneyText(total)}</td> : null}
              {isReceived ? <td>{quantityText(detail.totalQuantity)}</td> : null}
              <td />
            </tr>
          </tfoot>
        </table>
      </div>
      {showCost ? (
        <div className="grid justify-items-end text-sm text-muted">
          Tổng giá trị phiếu{' '}
          <strong className="text-lg tabular-nums text-foreground">{moneyText(total)}</strong>
        </div>
      ) : null}
    </>
  );
}

function TransferEditor({
  detail,
  scope,
  pending,
  onSave,
  onCancel,
  canCancel,
}: {
  detail: TransferDetail;
  scope: string;
  pending: boolean;
  onSave: (draft: TransferEdit) => void;
  onCancel: () => void;
  canCancel: boolean;
}) {
  const [lines, setLines] = useState<TransferLine[]>(() =>
    detail.items.length
      ? detail.items.map((line) => ({
          id: line.id,
          product: line.product
            ? { ...line.product, availableQuantity: line.availableQuantity ?? '0' }
            : undefined,
          quantity: String(line.quantity ?? ''),
          price: String((detail.kind === 'INBOUND' ? line.requestedUnitCost : line.unitCost) ?? ''),
          note: String(line.note ?? ''),
        }))
      : [blankTransferLine('edit')],
  );
  const ready = !pending && validTransferLines(lines);

  function save(finalize: boolean) {
    onSave({ version: Number(detail.version), finalize, items: transferItemPayload(lines) });
  }

  return (
    <>
      <TransferLineFields
        lines={lines}
        onChange={setLines}
        pending={pending}
        scope={scope}
        source={String(detail.sourceWarehouseId)}
      />
      <div className="flex flex-wrap items-center justify-end gap-2 border-t border-border pt-3">
        <button className="btn" disabled={!ready} onClick={() => save(false)} type="button">
          Lưu phiếu
        </button>
        <button
          className="btn btn-primary"
          disabled={!ready}
          onClick={() => save(true)}
          type="button"
        >
          <CircleCheck className="size-4" /> Chốt phiếu
        </button>
        {canCancel ? (
          <button className="btn" disabled={pending} onClick={onCancel} type="button">
            <XCircle className="size-4" /> Hủy
          </button>
        ) : null}
      </div>
    </>
  );
}

export function TransferDetailPanel({
  detail,
  scope,
  workspaceFilters,
  pending,
  permit,
  onAction,
  onReturn,
  onSave,
}: {
  detail: TransferDetail;
  scope: string;
  workspaceFilters: { branchId?: string; warehouseId?: string };
  pending: boolean;
  permit: (action: string) => boolean | undefined;
  onAction: (action: TransferAction) => void;
  onReturn: () => void;
  onSave: (draft: TransferEdit) => void;
}) {
  const status = detail.status;
  const { branchId, warehouseId } = workspaceFilters;
  const inWorkspace = (location?: TransferLocation) => {
    if (branchId) {
      return location?.type === 'branch' && (location.branchId ?? location.id) === branchId;
    }

    if (warehouseId) {
      return location?.type === 'warehouse' && location.id === warehouseId;
    }

    return true;
  };
  const canManageSource = detail.canManageSource && inWorkspace(detail.source);
  const canManageTarget = detail.canManageTarget && inWorkspace(detail.target);
  const canEdit = canManageSource && Boolean(permit('write'));
  const canSend = status === 'CONFIRMED' && canManageSource && permit('send');
  const canReceive = status === 'IN_TRANSIT' && canManageTarget && permit('receive');
  const canCancel =
    canManageSource && Boolean(permit('cancel')) && status !== 'RECEIVED' && status !== 'CANCELLED';
  const canReturn =
    canManageTarget &&
    permit('receive') &&
    permit('send') &&
    !detail.returned &&
    (status === 'IN_TRANSIT' || status === 'RECEIVED');
  const byAction = (action: string) => {
    const actor = detail.events?.find(
      (event) => event.action === 'stock-transfers.' + action,
    )?.actor;

    return actor?.fullName || actor?.username;
  };
  const moments = [
    {
      label: 'Giao hàng',
      at: detail.sentAt,
      actor:
        byAction('sendStockTransfer') ??
        (detail.kind === 'RETURN' ? detail.creator?.fullName : undefined),
    },
    {
      label: 'Nhận hàng',
      at: detail.receivedAt,
      actor: byAction('receiveStockTransfer') ?? byAction('returnStockTransfer'),
    },
    { label: 'Hủy', at: detail.cancelledAt, actor: byAction('cancelStockTransfer') },
  ];

  return (
    <article className="grid min-w-0 gap-4 rounded-2xl border border-border bg-surface-overlay p-4">
      <header className="grid gap-2 border-b border-border pb-3">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs text-muted">{kindText[detail.kind ?? 'OUTBOUND']}</span>
          <strong className="text-sm">{String(detail.code)}</strong>
          <TransferStatusBadge status={status} />
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <LocationView location={detail.source} />
          <ArrowRight aria-hidden="true" className="size-4 shrink-0 text-muted" />
          <LocationView location={detail.target} />
        </div>
      </header>
      <dl className="grid grid-cols-1 gap-3 text-sm sm:grid-cols-2">
        <div>
          <dt className="flex items-center gap-2 text-muted">
            <User className="size-4" /> Người yêu cầu
          </dt>
          <dd>
            {[detail.creator?.fullName, detail.creator?.phone].filter(Boolean).join(' · ') || '—'}
          </dd>
        </div>
        <div>
          <dt className="flex items-center gap-2 text-muted">
            <CalendarDays className="size-4" /> Ngày tạo
          </dt>
          <dd>{transferDate(detail.createdAt)}</dd>
        </div>
        {moments
          .filter(({ at }) => Boolean(at))
          .map(({ at, actor, label }) => (
            <div key={label}>
              <dt className="text-muted">{label}</dt>
              <dd>
                {actor ? <strong className="block">{actor}</strong> : null}
                {transferDate(at)}
              </dd>
            </div>
          ))}
      </dl>
      <div className="rounded-xl border border-dashed border-border p-3 text-sm">
        <span className="text-muted">Ghi chú phiếu</span>
        <p className="wrap-anywhere whitespace-pre-wrap">
          {String(detail.note ?? 'Không có ghi chú')}
        </p>
        {detail.returned ? (
          <p className="mt-2 text-sm text-muted">Phiếu trả {detail.returned.code}</p>
        ) : null}
      </div>
      {status === 'PREPARING' && canEdit ? (
        <TransferEditor
          canCancel={canCancel}
          detail={detail}
          key={detail.id + ':' + String(detail.version)}
          onCancel={() => onAction('cancel')}
          onSave={onSave}
          pending={pending}
          scope={scope}
        />
      ) : (
        <>
          <TransferItemTable detail={detail} />
          <div className="flex flex-wrap items-center justify-end gap-2 border-t border-border pt-3">
            {status === 'DRAFT' && canEdit ? (
              <button
                className="btn btn-primary"
                disabled={pending}
                onClick={() => onAction('open')}
                type="button"
              >
                <CircleCheck className="size-4" /> Mở phiếu
              </button>
            ) : null}
            {canSend ? (
              <button
                className="btn btn-primary"
                disabled={pending}
                onClick={() => onAction('send')}
                type="button"
              >
                <Box className="size-4" /> Xuất hàng
              </button>
            ) : null}
            {canReceive ? (
              <button
                className="btn btn-primary"
                disabled={pending}
                onClick={() => onAction('receive')}
                type="button"
              >
                <Box className="size-4" /> Xác nhận đã nhận hàng
              </button>
            ) : null}
            {canReturn ? (
              <button className="btn" disabled={pending} onClick={onReturn} type="button">
                <RotateCcw className="size-4" /> Trả hàng
              </button>
            ) : null}
            {canCancel ? (
              <button
                className="btn"
                disabled={pending}
                onClick={() => onAction('cancel')}
                type="button"
              >
                <XCircle className="size-4" /> {status === 'IN_TRANSIT' ? 'Hủy yêu cầu' : 'Hủy'}
              </button>
            ) : null}
          </div>
        </>
      )}
    </article>
  );
}
