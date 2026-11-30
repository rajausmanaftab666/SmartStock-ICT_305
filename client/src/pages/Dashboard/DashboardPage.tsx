import { useNavigate } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { MOVEMENT_REASON_LABEL, PO_STATUS_LABEL, type StockMovement } from '@shared';
import { ApiError } from '../../api/client';
import { dashboardApi } from '../../api/admin';
import { purchaseOrdersApi } from '../../api/purchaseOrders';
import { Badge } from '../../components/Badge';
import { BarPanel, DonutPanel, TrendPanel } from '../../components/Charts';
import { CellNumber, CellText, DataTable, type Column } from '../../components/DataTable';
import { LowStockBanner } from '../../components/LowStockBanner';
import { PageHeader } from '../../components/PageHeader';
import { StatCard } from '../../components/StatCard';
import { PO_STATUS_COLOUR } from '../../components/statusTone';
import { useCurrentUser, useSettings } from '../../hooks/useAuth';
import { useToast } from '../../hooks/useToast';
import { formatDateTime, formatMoney } from '../../lib/format';

/** Routes to whichever dashboard the signed-in role gets (S2, S6, S19). */
export function DashboardPage() {
  const user = useCurrentUser();
  if (user.role === 'admin') return <AdminDashboard />;
  if (user.role === 'manager') return <ManagerDashboard />;
  return <StaffDashboard />;
}

// ---------------------------------------------------------------------------
// Shared: the five most recent movements
// ---------------------------------------------------------------------------

function movementColumns(): Column<StockMovement>[] {
  return [
    {
      key: 'created_at',
      label: 'Date',
      render: (row) => <CellText value={formatDateTime(row.created_at)} tone="muted" />,
    },
    {
      key: 'product',
      label: 'Product',
      render: (row) => <CellText value={row.product_name} sub={row.product_sku} strong wrap />,
    },
    {
      key: 'type',
      label: 'Type',
      render: (row) => <Badge tone={row.type === 'IN' ? 'received' : 'rejected'}>{row.type}</Badge>,
    },
    {
      key: 'reason',
      label: 'Reason',
      render: (row) => <CellText value={MOVEMENT_REASON_LABEL[row.reason]} tone="muted" />,
    },
    {
      key: 'change',
      label: 'Change',
      align: 'right',
      render: (row) => (
        <CellNumber
          value={`${row.quantity_change > 0 ? '+' : ''}${row.quantity_change}`}
          strong
          tone={row.quantity_change > 0 ? 'success' : 'danger'}
        />
      ),
    },
    {
      key: 'balance_after',
      label: 'Balance',
      align: 'right',
      render: (row) => <CellNumber value={row.balance_after} />,
    },
    {
      key: 'reference',
      label: 'Reference',
      render: (row) => <CellText value={row.reference ?? '—'} mono tone="muted" />,
    },
    {
      key: 'user_name',
      label: 'User',
      render: (row) => <CellText value={row.user_name} tone="muted" />,
    },
  ];
}

function RecentMovements({ rows, loading }: { rows: StockMovement[]; loading: boolean }) {
  return (
    <DataTable
      title="Recent stock movements"
      columns={movementColumns()}
      rows={rows}
      rowKey={(row) => row.id}
      total={rows.length}
      page={1}
      limit={Math.max(rows.length, 1)}
      onPageChange={() => undefined}
      loading={loading}
      unit="movements"
      empty={{ title: 'No movements yet', text: 'Stock activity will appear here.' }}
    />
  );
}

// ---------------------------------------------------------------------------
// S2 — administrator
// ---------------------------------------------------------------------------

function AdminDashboard() {
  const navigate = useNavigate();
  const { data, isLoading } = useQuery({
    queryKey: ['dashboard', 'admin'],
    queryFn: dashboardApi.admin,
  });

  const roleBreakdown = (data?.users_by_role ?? [])
    .map((entry) => `${entry.count} ${entry.role}`)
    .join(' · ');

  return (
    <>
      <PageHeader
        title="Admin dashboard"
        subtitle="System-wide health: accounts, catalogue and order flow."
        actions={[
          { label: 'Add user', variant: 'primary', onClick: () => navigate('/users/new') },
          { label: 'Add supplier', variant: 'secondary', onClick: () => navigate('/suppliers/new') },
          { label: 'Add product', variant: 'secondary', onClick: () => navigate('/products/new') },
        ]}
      />

      <LowStockBanner />

      <div className="stat-grid">
        <StatCard label="Users" value={data?.users_total ?? '—'} note={roleBreakdown || 'accounts'} to="/users" />
        <StatCard
          label="Active suppliers"
          value={data?.active_suppliers ?? '—'}
          note={`of ${data?.total_suppliers ?? 0} on record`}
          to="/suppliers"
        />
        <StatCard
          label="Products"
          value={data?.total_products ?? '—'}
          note={`${data?.active_products ?? 0} active`}
          to="/products"
        />
        <StatCard
          label="Low stock"
          value={data?.low_stock_count ?? '—'}
          note="at or below minimum"
          tone="danger"
          to="/alerts"
        />
        <StatCard
          label="Pending approval"
          value={data?.pending_approval ?? '—'}
          note="awaiting a manager"
          tone="warning"
          to="/purchase-orders?status=pending_approval"
        />
        <StatCard
          label="Awaiting receipt"
          value={data?.awaiting_receipt ?? '—'}
          note="approved, shipped or partial"
          to="/purchase-orders?status=approved"
        />
      </div>

      <div className="chart-grid">
        <DonutPanel
          title="Purchase orders by status"
          totalLabel="orders"
          slices={(data?.orders_by_status ?? []).map((entry) => ({
            label: PO_STATUS_LABEL[entry.status],
            value: entry.count,
            colour: PO_STATUS_COLOUR[entry.status],
          }))}
        />
        <BarPanel
          title="Accounts by role"
          note="who can do what"
          points={(data?.users_by_role ?? []).map((entry) => ({
            label: entry.role,
            value: entry.count,
          }))}
        />
      </div>

      <RecentMovements rows={data?.recent_movements ?? []} loading={isLoading} />
    </>
  );
}

// ---------------------------------------------------------------------------
// S6 — inventory staff
// ---------------------------------------------------------------------------

function StaffDashboard() {
  const navigate = useNavigate();
  const { data, isLoading } = useQuery({
    queryKey: ['dashboard', 'staff'],
    queryFn: dashboardApi.staff,
  });

  return (
    <>
      <PageHeader
        title="Staff dashboard"
        subtitle="Your working day: stock accuracy, orders out, deliveries in."
        actions={[
          {
            label: 'New purchase order',
            variant: 'primary',
            onClick: () => navigate('/purchase-orders/new'),
          },
          { label: 'Record stock', variant: 'secondary', onClick: () => navigate('/stock/record') },
          { label: 'Add product', variant: 'secondary', onClick: () => navigate('/products/new') },
        ]}
      />

      <LowStockBanner />

      <div className="stat-grid">
        <StatCard
          label="Active products"
          value={data?.active_products ?? '—'}
          note="in the catalogue"
          to="/products?status=active"
        />
        <StatCard
          label="Low stock"
          value={data?.low_stock_count ?? '—'}
          note="need reordering"
          tone="danger"
          to="/alerts"
        />
        <StatCard
          label="My drafts"
          value={data?.my_drafts ?? '—'}
          note="not yet submitted"
          to="/purchase-orders?status=draft"
        />
        <StatCard
          label="Pending approval"
          value={data?.pending_approval ?? '—'}
          note="with the manager"
          tone="warning"
          to="/purchase-orders?status=pending_approval"
        />
        <StatCard
          label="Awaiting receipt"
          value={data?.awaiting_receipt ?? '—'}
          note="ready to receive"
          to="/stock/receive"
        />
      </div>

      <div className="chart-grid">
        <BarPanel
          title="Largest shortfalls"
          note="units below minimum"
          colour="#ef4444"
          points={(data?.top_shortfalls ?? []).map((item) => ({
            label: item.sku,
            value: item.shortfall,
          }))}
        />
      </div>

      <RecentMovements rows={data?.recent_movements ?? []} loading={isLoading} />
    </>
  );
}

// ---------------------------------------------------------------------------
// S19 — operations manager
// ---------------------------------------------------------------------------

function ManagerDashboard() {
  const navigate = useNavigate();
  const settings = useSettings();
  const toast = useToast();
  const queryClient = useQueryClient();

  const { data, isLoading } = useQuery({
    queryKey: ['dashboard', 'manager'],
    queryFn: dashboardApi.manager,
  });

  // Approving straight from the dashboard is the manager's main job — one
  // click from landing (§7 S19).
  const decide = useMutation({
    mutationFn: ({ id, action }: { id: number; action: 'approve' | 'reject' }) =>
      action === 'approve'
        ? purchaseOrdersApi.approve(id)
        : purchaseOrdersApi.reject(id, 'Rejected from the dashboard queue — see the order for detail.'),
    onSuccess: (order, { action }) => {
      void queryClient.invalidateQueries({ queryKey: ['dashboard'] });
      void queryClient.invalidateQueries({ queryKey: ['purchase-orders'] });
      toast.success(
        action === 'approve' ? `${order.po_number} approved.` : `${order.po_number} rejected.`
      );
    },
    onError: (error) =>
      toast.error(error instanceof ApiError ? error.message : 'That action could not be completed.'),
  });

  return (
    <>
      <PageHeader
        title="Manager dashboard"
        subtitle="Approvals first, then spend and stock health."
        actions={[
          {
            label: 'Review approvals',
            variant: 'primary',
            onClick: () => navigate('/purchase-orders?status=pending_approval'),
          },
          { label: 'Open reports', variant: 'secondary', onClick: () => navigate('/reports') },
        ]}
      />

      <LowStockBanner />

      <div className="stat-grid">
        <StatCard
          label="Pending approval"
          value={data?.pending_approval ?? '—'}
          note="your queue"
          tone="warning"
          to="/purchase-orders?status=pending_approval"
        />
        <StatCard
          label="Inventory value"
          value={formatMoney(data?.inventory_value ?? 0, settings.currency_symbol)}
          note="stock on hand at cost"
          to="/reports?type=stock-levels"
        />
        <StatCard
          label="Low stock"
          value={data?.low_stock_count ?? '—'}
          note="see the low stock report"
          tone="danger"
          to="/reports?type=low-stock"
        />
        <StatCard
          label="Approved this month"
          value={data?.approved_this_month ?? '—'}
          note="orders released"
          to="/purchase-orders?status=approved"
        />
        <StatCard
          label="Spend this month"
          value={formatMoney(data?.spend_this_month ?? 0, settings.currency_symbol)}
          note="approved orders"
          to="/reports?type=purchase-orders"
        />
      </div>

      <div className="card card--pad stack" style={{ gap: 'var(--s-4)' }}>
        <div className="row">
          <span className="card-title" style={{ flex: 1 }}>
            Pending approvals
          </span>
          <span className="badge" style={{ background: 'var(--warning-bg)', color: 'var(--warning-fg)' }}>
            {data?.pending_orders.length ?? 0} waiting
          </span>
        </div>

        {(data?.pending_orders.length ?? 0) === 0 ? (
          <span className="field__hint">Nothing is waiting on you. </span>
        ) : (
          <div className="approval-list">
            {data?.pending_orders.map((order) => (
              <div className="approval-row" key={order.id}>
                <button
                  type="button"
                  className="approval-row__link"
                  onClick={() => navigate(`/purchase-orders/${order.id}`)}
                >
                  <span className="mono" style={{ fontWeight: 500 }}>
                    {order.po_number}
                  </span>
                  <span className="muted"> · {order.supplier_name}</span>
                </button>
                <span className="num" style={{ fontWeight: 500 }}>
                  {formatMoney(order.total_amount, settings.currency_symbol)}
                </span>
                <span className="btn-group">
                  <button
                    type="button"
                    className="btn btn--primary btn--xs"
                    disabled={decide.isPending}
                    onClick={() => decide.mutate({ id: order.id, action: 'approve' })}
                  >
                    Approve
                  </button>
                  <button
                    type="button"
                    className="btn btn--danger btn--xs"
                    disabled={decide.isPending}
                    onClick={() => navigate(`/purchase-orders/${order.id}`)}
                  >
                    Reject…
                  </button>
                </span>
              </div>
            ))}
          </div>
        )}
      </div>

      <div className="chart-grid">
        <BarPanel
          title="Spend by supplier"
          note="last 60 days"
          points={(data?.spend_by_supplier ?? []).map((entry) => ({
            label: entry.supplier_name.split(' ')[0],
            value: entry.total,
          }))}
          format={(value) => formatMoney(value, settings.currency_symbol).replace('.00', '')}
        />
        <TrendPanel
          title="Stock movements"
          note="last 30 days · IN vs OUT"
          points={(data?.movement_trend ?? []).map((point) => ({
            label: point.day,
            in_qty: point.in_qty,
            out_qty: point.out_qty,
          }))}
        />
      </div>

      {isLoading && <span className="field__hint">Loading…</span>}
    </>
  );
}
