import Link from 'next/link';
import { useState } from 'react';
import { PackagePlus, Plus } from 'lucide-react';
import { useRelated } from '@/hooks/use-api';
import { allowed, getFeature } from '@/lib/features';
import { mapDisplay, mapEntity, mapList, mapRecord, mapRows, readPath } from '@/lib/mappers';
import type { Action, DataRow, Feature, User } from '@/lib/types';
import { DataTable, Facts, Summary } from './data-table';
import { Badge, ErrorBlock, Loading } from './ui';

export function visibleActions(feature: Feature, row: DataRow, user: User): Action[] {
  return (feature.actions ?? []).filter(
    (action) =>
      allowed(action.roles, user.role) &&
      (!action.states || action.states.includes(String(row.status))) &&
      (!action.ownOnly || user.role === 'MANAGER' || row.requestedBy === user.id) &&
      (!(
        feature.key === 'deliveries' &&
        ['deliver', 'fail'].includes(action.key) &&
        user.role === 'DELIVERY'
      ) ||
        row.assignedTo === user.id),
  );
}

export function RecordDetail({
  feature,
  row,
  user,
  onAction,
  onEdit,
  onCreateRelated,
}: {
  feature: Feature;
  row: DataRow;
  user: User;
  onAction: (action: Action) => void;
  onEdit: () => void;
  onCreateRelated: (key: string, values: Record<string, string>) => void;
}) {
  const [tab, setTab] = useState('items');
  const id = String(row.id ?? readPath(row, 'product.id') ?? '');
  const isOrder = feature.key === 'sales-orders';
  const isCustomer = feature.key === 'customers';
  const canDelivery = allowed(getFeature('deliveries')?.roles, user.role);
  const canInvoice = allowed(getFeature('invoices')?.roles, user.role);
  const deliveries = useRelated(
    'deliveries',
    { salesOrderId: id, page: 1, limit: 100 },
    isOrder && canDelivery,
  );
  const invoices = useRelated(
    'invoices',
    { salesOrderId: id, page: 1, limit: 100 },
    isOrder && canInvoice,
  );
  const payments = useRelated(
    `sales-orders/${id}/payment-summary`,
    {},
    isOrder && ['SALES', 'ACCOUNTANT', 'MANAGER', 'ADMIN'].includes(user.role),
  );
  const receivables = useRelated(
    `customers/${id}/receivables`,
    {},
    isCustomer && allowed(getFeature('customers')?.roles, user.role),
  );
  const productStock = useRelated(
    `products/${id}/inventory`,
    {},
    feature.key === 'products' && allowed(getFeature('inventory')?.roles, user.role),
  );
  const stockCheck = useRelated(
    `sales-orders/${id}/stock-check`,
    {},
    isOrder && ['SALES', 'MANAGER'].includes(user.role),
  );
  const canEdit =
    allowed(feature.editRoles, user.role) &&
    (!feature.editStates || feature.editStates.includes(String(row.status)));
  const actions = visibleActions(feature, row, user);
  const items = mapRows(row.items);
  const itemColumns = [...new Set(items.flatMap((item) => Object.keys(item)))].filter(
    (key) => !['id', 'product', 'deliveryItemId'].includes(key),
  );
  const scalarFields = Object.entries(row)
    .filter(
      ([key, value]) =>
        !['id', 'items', 'code', 'name', 'status'].includes(key) &&
        !Array.isArray(value) &&
        (value === null || typeof value !== 'object'),
    )
    .map(([key]) => key);
  const paymentRow = mapRecord(payments.data?.data);
  const tabs = [
    { value: 'items', label: `Mặt hàng · ${items.length}` },
    ...(isOrder && canDelivery ? [{ value: 'deliveries', label: 'Đợt giao' }] : []),
    ...(isOrder && canInvoice ? [{ value: 'invoices', label: 'Hóa đơn' }] : []),
    { value: 'info', label: 'Thông tin' },
  ];

  return (
    <div className="record-detail">
      <header className="record-heading">
        <div>
          <div className="flex flex-wrap items-center gap-3">
            <h1>
              {feature.key === 'sales-orders'
                ? 'Chi tiết đơn bán'
                : row.product
                  ? mapEntity(mapRecord(row.product), 'name')
                  : mapEntity(row, row.name ? 'name' : row.code ? 'code' : 'id')}
            </h1>
            {row.status !== undefined && <Badge value={row.status} />}
          </div>
          {row.code !== undefined && (
            <p className="mt-2 break-all font-mono text-xs text-muted">{String(row.code)}</p>
          )}
          {isOrder && (
            <p className="mt-2 text-sm">
              <Link
                className="text-link"
                href={`/workspace/customers/${mapEntity(row, 'customerId')}`}
              >
                {mapEntity(mapRecord(row.customer), 'name')}
              </Link>
              <span className="text-muted"> · {mapDisplay(row, 'orderDate')}</span>
            </p>
          )}
        </div>
        <div className="record-actions">
          {canEdit && (
            <button className="btn" onClick={onEdit}>
              Sửa nháp / thông tin
            </button>
          )}
          {isOrder &&
            allowed(getFeature('deliveries')?.createRoles, user.role) &&
            ['CONFIRMED', 'PROCESSING', 'PARTIALLY_DELIVERED'].includes(String(row.status)) && (
              <button
                className="btn btn-primary"
                onClick={() =>
                  onCreateRelated('deliveries', {
                    salesOrderId: id,
                    customerId: String(row.customerId ?? ''),
                  })
                }
              >
                <Plus className="size-4" />
                Tạo đợt giao
              </button>
            )}
        </div>
      </header>
      {isOrder &&
        stockCheck.data &&
        mapRows(mapRecord(stockCheck.data.data).items).some(
          (item) => Number(item.shortageQuantity ?? 0) > 0,
        ) && (
          <div className="warning-banner">
            <PackagePlus className="size-4 shrink-0" />
            <div>
              <strong className="font-medium">Còn mặt hàng chưa đủ giữ hàng</strong>
              <p className="mt-1 text-xs text-muted">
                Có thể giao phần đã giữ và bổ sung phần thiếu khi kho có hàng.
              </p>
            </div>
          </div>
        )}
      {stockCheck.error && (
        <ErrorBlock
          error={stockCheck.error}
          retry={() => {
            void stockCheck.refetch();
          }}
        />
      )}
      {actions.length > 0 && (
        <div className="action-strip">
          {actions.map((action) => (
            <button
              key={action.key}
              className={`btn ${action.destructive ? 'btn-danger' : ''}`}
              onClick={() => onAction(action)}
            >
              {action.label}
            </button>
          ))}
        </div>
      )}
      {isCustomer && (
        <div className="action-strip">
          {allowed(getFeature('contacts')?.roles, user.role) && (
            <Link className="btn" href={`/workspace/contacts?customerId=${id}`}>
              Người liên hệ
            </Link>
          )}
          {allowed(getFeature('addresses')?.roles, user.role) && (
            <Link className="btn" href={`/workspace/addresses?customerId=${id}`}>
              Địa chỉ giao hàng
            </Link>
          )}
          {allowed(getFeature('sales-orders')?.roles, user.role) && (
            <Link className="btn" href={`/workspace/sales-orders?customerId=${id}`}>
              Đơn bán của khách
            </Link>
          )}
        </div>
      )}
      <div className={`record-grid ${isOrder ? 'order-record-grid' : ''}`}>
        <section className="card min-w-0">
          {items.length > 0 || isOrder ? (
            <>
              <div className="tabs" role="tablist" aria-label="Nội dung chứng từ">
                {tabs.map((entry) => (
                  <button
                    className="tab"
                    key={entry.value}
                    type="button"
                    role="tab"
                    aria-selected={tab === entry.value}
                    aria-controls="record-panel"
                    id={`record-tab-${entry.value}`}
                    onClick={() => setTab(entry.value)}
                  >
                    {entry.label}
                  </button>
                ))}
              </div>
              <div id="record-panel" role="tabpanel" aria-labelledby={`record-tab-${tab}`}>
                {tab === 'items' && (
                  <>
                    <DataTable
                      rows={items}
                      columns={
                        isOrder
                          ? [
                              'product.name',
                              'quantity',
                              'deliveredQuantity',
                              'reservedQuantity',
                              'unitPrice',
                              'totalAmount',
                            ]
                          : [
                              ...(items.some((item) => item.product) ? ['product.name'] : []),
                              ...itemColumns,
                            ]
                      }
                    />
                    <p className="px-5 py-4 text-xs text-muted">
                      {isOrder
                        ? '“Đã xuất” là lượng đã rời kho, chưa đồng nghĩa giao thành công.'
                        : 'Số lượng, giá và tổng tiền theo dữ liệu backend.'}
                    </p>
                  </>
                )}
                {tab === 'info' && (
                  <div className="p-5">
                    <Facts row={row} fields={scalarFields} />
                  </div>
                )}
                {tab === 'deliveries' &&
                  (deliveries.isLoading ? (
                    <Loading />
                  ) : deliveries.error ? (
                    <ErrorBlock error={deliveries.error} />
                  ) : (
                    <DataTable
                      rows={mapList(deliveries.data ?? { success: true }).rows}
                      columns={['code', 'deliveryDate', 'status', 'receivedBy']}
                      onSelect={(delivery) => {
                        window.location.assign(`/workspace/deliveries/${delivery.id}`);
                      }}
                    />
                  ))}
                {tab === 'invoices' &&
                  (invoices.isLoading ? (
                    <Loading />
                  ) : invoices.error ? (
                    <ErrorBlock error={invoices.error} />
                  ) : (
                    <DataTable
                      rows={mapList(invoices.data ?? { success: true }).rows}
                      columns={[
                        'code',
                        'invoiceDate',
                        'dueDate',
                        'totalAmount',
                        'outstandingAmount',
                        'status',
                      ]}
                      onSelect={(invoice) => {
                        window.location.assign(`/workspace/invoices/${invoice.id}`);
                      }}
                    />
                  ))}
              </div>
            </>
          ) : (
            <div className="p-5">
              <h2>Thông tin {feature.singular}</h2>
              <Facts row={row} fields={scalarFields} />
            </div>
          )}
        </section>
        {isOrder && (
          <aside className="record-aside">
            <section className="card p-5">
              <h2>Giá trị đơn</h2>
              <Facts
                row={row}
                fields={['subtotal', 'discountAmount', 'taxAmount', 'totalAmount']}
              />
            </section>
            <section className="card p-5">
              <h2>Hóa đơn & số dư</h2>
              {payments.isLoading ? (
                <Loading />
              ) : payments.error ? (
                <ErrorBlock error={payments.error} />
              ) : (
                <Facts
                  row={paymentRow}
                  fields={[
                    'invoicedAmount',
                    'unbilledAmount',
                    'paidAmount',
                    'invoiceOutstandingAmount',
                    'paymentStatus',
                  ]}
                />
              )}
              <p className="mt-4 text-xs text-muted">
                Không cộng phần chưa lập hóa đơn vào công nợ.
              </p>
            </section>
            <section className="card p-5">
              <h2>Thông tin giao nhận</h2>
              <p className="mt-4 text-sm">{mapEntity(mapRecord(row.customer), 'name')}</p>
              <p className="mt-2 text-sm text-muted">
                {mapEntity(mapRecord(row.shippingAddress), 'address')}
              </p>
              <Facts row={row} fields={['orderDate', 'paymentDueDate']} />
            </section>
          </aside>
        )}
      </div>
      {isOrder &&
        allowed(getFeature('sale-returns')?.createRoles, user.role) &&
        !['DRAFT', 'CANCELLED'].includes(String(row.status)) && (
          <button
            className="btn self-start"
            onClick={() =>
              onCreateRelated('sale-returns', {
                salesOrderId: id,
                customerId: String(row.customerId ?? ''),
              })
            }
          >
            Tạo yêu cầu trả hàng
          </button>
        )}
      {feature.key === 'import-orders' &&
        ['APPROVED', 'PARTIALLY_RECEIVED'].includes(String(row.status)) &&
        allowed(getFeature('product-receipts')?.createRoles, user.role) && (
          <button
            className="btn btn-primary self-start"
            onClick={() => onCreateRelated('product-receipts', { importOrderId: id })}
          >
            Lập phiếu nhập kho
          </button>
        )}
      {feature.key === 'deliveries' &&
        row.status === 'DELIVERED' &&
        allowed(getFeature('invoices')?.createRoles, user.role) && (
          <button
            className="btn btn-primary self-start"
            onClick={() => onCreateRelated('invoices', { deliveryId: id })}
          >
            Lập hóa đơn từ đợt giao
          </button>
        )}
      {feature.key === 'quotations' &&
        row.status === 'ACCEPTED' &&
        allowed(getFeature('sales-orders')?.createRoles, user.role) && (
          <button
            className="btn btn-primary self-start"
            onClick={() =>
              onCreateRelated('sales-orders', {
                quotationId: id,
                customerId: String(row.customerId ?? ''),
              })
            }
          >
            Tạo đơn từ báo giá
          </button>
        )}
      {feature.key === 'sale-requests' &&
        ['SUBMITTED', 'QUOTED', 'APPROVED'].includes(String(row.status)) &&
        allowed(getFeature('quotations')?.createRoles, user.role) && (
          <button
            className="btn btn-primary self-start"
            onClick={() =>
              onCreateRelated('quotations', {
                saleRequestId: id,
                customerId: String(
                  readPath(row, 'customer.id') ??
                    readPath(row, 'requestedByContact.customerId') ??
                    '',
                ),
              })
            }
          >
            Lập báo giá
          </button>
        )}
      {isCustomer && (
        <section className="card p-5">
          <h2>Công nợ khách hàng</h2>
          {receivables.isLoading ? (
            <Loading />
          ) : receivables.error ? (
            <ErrorBlock error={receivables.error} />
          ) : (
            <>
              <Summary row={mapRecord(receivables.data?.data)} />
              <DataTable
                rows={mapRows(mapRecord(receivables.data?.data).invoices)}
                columns={[
                  'code',
                  'invoiceDate',
                  'dueDate',
                  'totalAmount',
                  'outstandingAmount',
                  'status',
                ]}
              />
            </>
          )}
        </section>
      )}
      {feature.key === 'products' && allowed(getFeature('inventory')?.roles, user.role) && (
        <section className="card p-5">
          <h2>Tồn kho mặc định</h2>
          {productStock.error ? (
            <ErrorBlock error={productStock.error} />
          ) : productStock.isLoading ? (
            <Loading />
          ) : (
            <Facts
              row={mapRecord(productStock.data?.data)}
              fields={['quantity', 'reservedQuantity', 'availableQuantity', 'updatedAt']}
            />
          )}
        </section>
      )}
      {feature.key === 'approval-requests' && Boolean(row.referenceId) && (
        <Link
          className="btn self-start"
          href={`/workspace/${({ STOCK_ADJUSTMENT: 'stock-adjustments', SALE_RETURN: 'sale-returns', DISCOUNT_POLICY: 'discount-policies', SALES_ORDER: 'sales-orders' } as Record<string, string>)[String(row.type)] ?? ''}/${row.referenceId}`}
        >
          Mở chứng từ nguồn
        </Link>
      )}
    </div>
  );
}
