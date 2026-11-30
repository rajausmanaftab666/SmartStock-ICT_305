import type { ReportQuery, ReportResult } from '@shared';
import { getSettings } from '../settings/settings.service';
import * as repo from './reports.repo';

function money(value: number, symbol: string): string {
  return `${symbol}${Number(value ?? 0).toLocaleString('en-AU', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

/**
 * Builds one of the four reports in §6.9. Each returns its own columns, rows
 * and chart series, so the screen renders whichever is selected without
 * knowing anything about the individual report.
 */
export async function run(query: ReportQuery): Promise<ReportResult> {
  const settings = await getSettings();
  const symbol = settings.currency_symbol;

  switch (query.type) {
    case 'low-stock': {
      const rows = await repo.lowStock(query);
      return {
        type: query.type,
        title: 'Low stock',
        columns: [
          { key: 'product', label: 'Product' },
          { key: 'sku', label: 'SKU' },
          { key: 'supplier', label: 'Supplier' },
          { key: 'in_stock', label: 'In stock', align: 'right' },
          { key: 'min_level', label: 'Min level', align: 'right' },
          { key: 'shortfall', label: 'Shortfall', align: 'right' },
          { key: 'suggested_order', label: 'Suggested order', align: 'right' },
        ],
        rows,
        chart: {
          title: 'Shortfall by product',
          note: 'units below minimum',
          kind: 'bar',
          points: rows.slice(0, 8).map((row) => ({
            label: String(row.sku),
            value: Number(row.shortfall),
          })),
        },
        summary: `${rows.length} products below minimum`,
      };
    }

    case 'stock-movements': {
      const [rows, trend] = await Promise.all([repo.movements(query), repo.movementTrend(query)]);
      return {
        type: query.type,
        title: 'Stock movement history',
        columns: [
          { key: 'date', label: 'Date' },
          { key: 'product', label: 'Product' },
          { key: 'sku', label: 'SKU' },
          { key: 'type', label: 'Type' },
          { key: 'reason', label: 'Reason' },
          { key: 'change', label: 'Change', align: 'right' },
          { key: 'balance_after', label: 'Balance after', align: 'right' },
          { key: 'reference', label: 'Reference' },
          { key: 'user', label: 'User' },
        ],
        rows,
        chart: {
          title: 'Stock movements',
          note: 'IN vs OUT over time',
          kind: 'line',
          points: trend,
        },
        summary: `${rows.length} movements in range`,
      };
    }

    case 'purchase-orders': {
      const [rows, spend] = await Promise.all([
        repo.purchaseOrders(query),
        repo.spendBySupplier(query),
      ]);
      const total = rows.reduce((sum, row) => sum + Number(row.total ?? 0), 0);
      return {
        type: query.type,
        title: 'Purchase order summary',
        columns: [
          { key: 'po_number', label: 'PO number' },
          { key: 'supplier', label: 'Supplier' },
          { key: 'order_date', label: 'Order date' },
          { key: 'status', label: 'Status' },
          { key: 'lines', label: 'Lines', align: 'right' },
          { key: 'total', label: 'Total', align: 'right' },
          { key: 'approved_by', label: 'Approved by' },
        ],
        rows,
        chart: {
          title: 'Spend by supplier',
          note: 'approved orders in range',
          kind: 'bar',
          points: spend,
        },
        summary: `${rows.length} orders · ${money(total, symbol)} total`,
      };
    }

    case 'stock-levels':
    default: {
      const [rows, byCategory] = await Promise.all([
        repo.stockLevels(query),
        repo.stockValueByCategory(query),
      ]);
      const value = rows.reduce((sum, row) => sum + Number(row.stock_value ?? 0), 0);
      return {
        type: 'stock-levels',
        title: 'Stock levels',
        columns: [
          { key: 'sku', label: 'SKU' },
          { key: 'product', label: 'Product' },
          { key: 'category', label: 'Category' },
          { key: 'supplier', label: 'Supplier' },
          { key: 'in_stock', label: 'In stock', align: 'right' },
          { key: 'min_level', label: 'Min level', align: 'right' },
          { key: 'unit_price', label: 'Unit price', align: 'right' },
          { key: 'stock_value', label: 'Stock value', align: 'right' },
        ],
        rows,
        chart: {
          title: 'Stock value by category',
          note: 'at cost',
          kind: 'bar',
          points: byCategory,
        },
        summary: `${rows.length} products · total value ${money(value, symbol)}`,
      };
    }
  }
}
