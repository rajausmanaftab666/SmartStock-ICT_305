import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { REPORT_TYPES, type ReportType } from '@shared';
import { ApiError } from '../../api/client';
import { reportsApi, type ReportParams } from '../../api/admin';
import { BarPanel, TrendPanel } from '../../components/Charts';
import { CellNumber, CellText, DataTable, type Column } from '../../components/DataTable';
import { PageHeader } from '../../components/PageHeader';
import { useSettings } from '../../hooks/useAuth';
import { useCategories, useSuppliers } from '../../hooks/useLookups';
import { useToast } from '../../hooks/useToast';
import { formatMoney } from '../../lib/format';

type Row = Record<string, string | number | null>;

const REPORT_CARDS: Record<ReportType, { label: string; note: string }> = {
  'stock-levels': { label: 'Stock levels', note: 'Stock and value by category' },
  'low-stock': { label: 'Low stock', note: 'Shortfall and suggested order quantity' },
  'stock-movements': { label: 'Stock movement history', note: 'IN vs OUT over time' },
  'purchase-orders': { label: 'Purchase order summary', note: 'Spend by supplier and status' },
};

/** Columns whose values are money and should be formatted as such. */
const MONEY_KEYS = new Set(['unit_price', 'stock_value', 'total']);

/** S20 — four reports, a shared filter bar, one chart, one table, CSV export. */
export function ReportsPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const settings = useSettings();
  const toast = useToast();

  const initialType = (searchParams.get('type') as ReportType) ?? 'stock-levels';
  const [type, setType] = useState<ReportType>(
    REPORT_TYPES.includes(initialType) ? initialType : 'stock-levels'
  );
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [categoryId, setCategoryId] = useState('all');
  const [supplierId, setSupplierId] = useState('all');
  const [status, setStatus] = useState('all');
  const [exporting, setExporting] = useState(false);

  /** Stock levels and low stock are a snapshot of now — a date range means nothing. */
  const usesDateRange = type === 'stock-movements' || type === 'purchase-orders';

  const categories = useCategories();
  const suppliers = useSuppliers();

  const params: ReportParams = {
    type,
    // Not sent at all for the snapshot reports, so a range left over from a
    // previously selected report cannot silently narrow the results.
    date_from: usesDateRange ? dateFrom || undefined : undefined,
    date_to: usesDateRange ? dateTo || undefined : undefined,
    category_id: categoryId,
    supplier_id: supplierId,
    status,
  };

  const reportQuery = useQuery({
    queryKey: ['reports', params],
    queryFn: () => reportsApi.run(params),
  });

  const report = reportQuery.data;

  function chooseType(next: ReportType) {
    setType(next);
    setSearchParams({ type: next }, { replace: true });
  }

  /**
   * Fetched rather than linked so the session cookie is sent, a 403 can be
   * shown as a toast, and the filename the server chose is honoured.
   */
  async function exportCsv() {
    setExporting(true);
    try {
      const response = await fetch(reportsApi.csvUrl(params), { credentials: 'same-origin' });
      if (!response.ok) throw new ApiError(response.status, 'The export was refused.');

      const disposition = response.headers.get('content-disposition') ?? '';
      const filename =
        /filename="([^"]+)"/.exec(disposition)?.[1] ?? `smartstock-${type}.csv`;

      const blob = await response.blob();
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = filename;
      document.body.append(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);

      toast.success(`Exported ${filename}`);
    } catch (error) {
      toast.error(error instanceof ApiError ? error.message : 'Could not export the CSV.');
    } finally {
      setExporting(false);
    }
  }

  const columns: Column<Row>[] = (report?.columns ?? []).map((column) => ({
    key: column.key,
    label: column.label,
    align: column.align,
    render: (row) => {
      const value = row[column.key];
      if (column.align === 'right') {
        return (
          <CellNumber
            value={
              MONEY_KEYS.has(column.key)
                ? formatMoney(Number(value ?? 0), settings.currency_symbol)
                : (value ?? '—')
            }
          />
        );
      }
      return <CellText value={value === null || value === '' ? '—' : String(value)} wrap />;
    },
  }));

  return (
    <>
      <PageHeader
        title="Reports"
        subtitle="Four reports, shared filters, chart plus table, CSV export."
      />

      <div className="report-cards">
        {REPORT_TYPES.map((candidate) => (
          <button
            key={candidate}
            type="button"
            className={`report-card${type === candidate ? ' report-card--active' : ''}`}
            onClick={() => chooseType(candidate)}
          >
            <span className="report-card__label">{REPORT_CARDS[candidate].label}</span>
            <span className="report-card__note">{REPORT_CARDS[candidate].note}</span>
          </button>
        ))}
      </div>

      <div className="card report-filters">
        {/*
          Only the two reports that describe activity over time take a date
          range. Stock levels and low stock are a snapshot of how things stand
          right now, so a date range would have nothing to filter.
        */}
        {usesDateRange && (
          <>
            <label className="field">
              <span className="field__label">Date from</span>
              <input
                type="date"
                className="input input--sm"
                value={dateFrom}
                onChange={(event) => setDateFrom(event.target.value)}
              />
            </label>
            <label className="field">
              <span className="field__label">Date to</span>
              <input
                type="date"
                className="input input--sm"
                value={dateTo}
                onChange={(event) => setDateTo(event.target.value)}
              />
            </label>
          </>
        )}

        {type === 'stock-levels' && (
          <label className="field">
            <span className="field__label">Category</span>
            <select
              className="select select--sm"
              value={categoryId}
              onChange={(event) => setCategoryId(event.target.value)}
            >
              <option value="all">All categories</option>
              {(categories.data ?? []).map((category) => (
                <option key={category.id} value={category.id}>
                  {category.name}
                </option>
              ))}
            </select>
          </label>
        )}

        {type !== 'stock-movements' && (
          <label className="field">
            <span className="field__label">Supplier</span>
            <select
              className="select select--sm"
              value={supplierId}
              onChange={(event) => setSupplierId(event.target.value)}
            >
              <option value="all">All suppliers</option>
              {(suppliers.data ?? []).map((supplier) => (
                <option key={supplier.id} value={supplier.id}>
                  {supplier.name}
                </option>
              ))}
            </select>
          </label>
        )}

        {type === 'purchase-orders' && (
          <label className="field">
            <span className="field__label">Status</span>
            <select
              className="select select--sm"
              value={status}
              onChange={(event) => setStatus(event.target.value)}
            >
              <option value="all">All statuses</option>
              <option value="draft">Draft</option>
              <option value="pending_approval">Pending approval</option>
              <option value="approved">Approved</option>
              <option value="shipped">Shipped</option>
              <option value="partially_received">Partially received</option>
              <option value="received">Received</option>
              <option value="rejected">Rejected</option>
              <option value="cancelled">Cancelled</option>
            </select>
          </label>
        )}

        <span className="spacer" />

        <button
          type="button"
          className="btn btn--secondary btn--sm"
          onClick={exportCsv}
          disabled={exporting || reportQuery.isLoading}
        >
          {exporting ? 'Exporting…' : 'Export CSV'}
        </button>
      </div>

      {report &&
        (report.chart.kind === 'line' ? (
          <TrendPanel
            title={report.chart.title}
            note={report.chart.note}
            points={report.chart.points.map((point) => ({
              label: point.label,
              in_qty: point.value,
              out_qty: point.secondary ?? 0,
            }))}
          />
        ) : (
          <BarPanel
            title={report.chart.title}
            note={report.chart.note}
            colour={report.type === 'low-stock' ? '#ef4444' : undefined}
            points={report.chart.points}
            format={
              report.type === 'stock-levels' || report.type === 'purchase-orders'
                ? (value) => formatMoney(value, settings.currency_symbol).replace('.00', '')
                : undefined
            }
          />
        ))}

      <DataTable
        title={report?.title ?? 'Report'}
        columns={columns}
        rows={(report?.rows ?? []) as Row[]}
        // Report rows are projections with no stable id of their own.
        rowKey={(_row, index) => index}
        total={report?.rows.length ?? 0}
        page={1}
        limit={Math.max(report?.rows.length ?? 1, 1)}
        onPageChange={() => undefined}
        loading={reportQuery.isLoading}
        unit="rows"
        empty={{
          title: 'Nothing in this range',
          text: 'Widen the date range or clear the filters.',
        }}
      />

      {report && <span className="field__hint">{report.summary}</span>}
    </>
  );
}
