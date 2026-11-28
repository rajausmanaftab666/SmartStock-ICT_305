import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import type { PurchaseOrder } from '@shared';
import { purchaseOrdersApi } from '../../api/purchaseOrders';
import { Badge } from '../../components/Badge';
import {
  CellActions,
  CellNumber,
  CellText,
  DataTable,
  type Column,
} from '../../components/DataTable';
import { PageHeader } from '../../components/PageHeader';
import { useSettings } from '../../hooks/useAuth';
import { formatDate, formatMoney } from '../../lib/format';

const PAGE_SIZE = 20;

/**
 * Every state an order can be in while still owing stock. The three are
 * deliberately shown together: an order can be received as soon as it is
 * approved, because a supplier may never mark it shipped, and a part-delivered
 * order still has goods outstanding.
 */
const TABS = [
  { value: 'awaiting_receipt', label: 'All waiting' },
  { value: 'approved', label: 'Approved' },
  { value: 'shipped', label: 'Shipped' },
  { value: 'partially_received', label: 'Part delivered' },
];

function isoToday(): string {
  const now = new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

/**
 * The receiving queue — every order with stock still to come, in one place.
 *
 * Booking in deliveries is one of the main jobs inventory staff do, and
 * previously it could only be reached by finding the right order in the full
 * purchase order list and noticing that it was receivable. This screen removes
 * that step: everything outstanding is listed together, oldest expected date
 * first, with anything overdue flagged.
 */
export function ReceiveQueuePage() {
  const navigate = useNavigate();
  const settings = useSettings();
  const today = isoToday();

  const [tab, setTab] = useState('awaiting_receipt');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);

  const listQuery = useQuery({
    queryKey: ['purchase-orders', 'receive-queue', { tab, search, page }],
    queryFn: () =>
      purchaseOrdersApi.list({
        bucket: tab === 'awaiting_receipt' ? 'awaiting_receipt' : undefined,
        status: tab === 'awaiting_receipt' ? undefined : tab,
        search: search || undefined,
        page,
        limit: PAGE_SIZE,
      }),
  });

  const rows = listQuery.data?.rows ?? [];

  // Oldest expected date first — whatever is most overdue needs attention most.
  const ordered = [...rows].sort((a, b) =>
    (a.expected_date ?? '9999-12-31').localeCompare(b.expected_date ?? '9999-12-31')
  );

  const isOverdue = (order: PurchaseOrder) =>
    Boolean(order.expected_date) && (order.expected_date as string) < today;

  const columns: Column<PurchaseOrder>[] = [
    {
      key: 'po_number',
      label: 'PO number',
      render: (row) => <CellText value={row.po_number} mono strong />,
    },
    {
      key: 'supplier_name',
      label: 'Supplier',
      render: (row) => <CellText value={row.supplier_name} wrap />,
    },
    {
      key: 'expected_date',
      label: 'Expected',
      render: (row) => (
        <CellText
          value={
            row.expected_date
              ? `${formatDate(row.expected_date)}${isOverdue(row) ? ' · overdue' : ''}`
              : '—'
          }
          tone={isOverdue(row) ? 'danger' : 'muted'}
          strong={isOverdue(row)}
        />
      ),
    },
    { key: 'status', label: 'Status', render: (row) => <Badge tone={row.status} /> },
    {
      key: 'line_count',
      label: 'Lines',
      align: 'right',
      render: (row) => <CellNumber value={row.line_count} />,
    },
    {
      key: 'outstanding',
      label: 'Units to come',
      align: 'right',
      render: (row) => (
        <CellNumber value={row.units_ordered - row.units_received} strong />
      ),
    },
    {
      key: 'total_amount',
      label: 'Order total',
      align: 'right',
      render: (row) => (
        <CellNumber value={formatMoney(row.total_amount, settings.currency_symbol)} />
      ),
    },
    {
      key: 'actions',
      label: '',
      align: 'right',
      render: (row) => (
        <CellActions>
          <button
            type="button"
            className="btn btn--primary btn--xs"
            onClick={() => navigate(`/purchase-orders/${row.id}/receive`)}
          >
            Receive
          </button>
        </CellActions>
      ),
    },
  ];

  const overdueCount = ordered.filter(isOverdue).length;

  return (
    <>
      <PageHeader
        title="Receive stock"
        subtitle="Every order with goods still to come — approved, shipped or part delivered. Oldest expected date first."
      />

      {overdueCount > 0 && (
        <div className="banner" role="status">
          <svg
            width="18"
            height="18"
            viewBox="0 0 24 24"
            fill="none"
            stroke="#dc6803"
            strokeWidth="1.8"
            strokeLinecap="round"
            aria-hidden="true"
          >
            <path d="M12 4 3 20h18L12 4Zm0 6v5m0 3v.01" />
          </svg>
          <span className="banner__text">
            {overdueCount} {overdueCount === 1 ? 'order is' : 'orders are'} past their expected
            delivery date.
          </span>
        </div>
      )}

      <DataTable
        title="Waiting to be received"
        columns={columns}
        rows={ordered}
        rowKey={(row) => row.id}
        total={listQuery.data?.total ?? 0}
        page={page}
        limit={PAGE_SIZE}
        onPageChange={setPage}
        loading={listQuery.isLoading}
        onRowClick={(row) => navigate(`/purchase-orders/${row.id}`)}
        rowTinted={isOverdue}
        unit="orders"
        search={{
          value: search,
          onChange: (value) => {
            setSearch(value);
            setPage(1);
          },
          placeholder: 'Search PO number or supplier',
        }}
        tabs={{
          value: tab,
          options: TABS,
          onChange: (value) => {
            setTab(value);
            setPage(1);
          },
        }}
        empty={{
          title: 'Nothing waiting',
          text: 'Orders appear here once a manager approves them, and drop off once every line has been received.',
        }}
      />
    </>
  );
}
