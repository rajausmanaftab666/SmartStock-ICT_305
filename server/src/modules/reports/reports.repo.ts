import type { ReportQuery } from '@shared';
import { pool } from '../../config/db';

type Row = Record<string, string | number | null>;

/** Collects `WHERE` fragments and their bound values in step. */
class Filters {
  readonly values: unknown[] = [];
  private readonly conditions: string[] = [];

  add(fragment: (placeholder: string) => string, value: unknown): void {
    if (value === undefined || value === null || value === '') return;
    this.values.push(value);
    this.conditions.push(fragment(`$${this.values.length}`));
  }

  raw(condition: string): void {
    this.conditions.push(condition);
  }

  where(): string {
    return this.conditions.length ? `WHERE ${this.conditions.join(' AND ')}` : '';
  }
}

export async function stockLevels(query: ReportQuery): Promise<Row[]> {
  const filters = new Filters();
  filters.add((p) => `p.category_id = ${p}`, query.category_id);
  filters.add((p) => `p.supplier_id = ${p}`, query.supplier_id);

  const result = await pool.query<Row>(
    `SELECT p.sku,
            p.name AS product,
            c.name AS category,
            s.name AS supplier,
            p.quantity_in_stock AS in_stock,
            p.min_stock_level AS min_level,
            p.unit_price,
            ROUND(p.quantity_in_stock * p.unit_price, 2) AS stock_value
       FROM products p
       JOIN categories c ON c.id = p.category_id
       JOIN suppliers  s ON s.id = p.supplier_id
       ${filters.where()}
      ORDER BY c.name, p.name`,
    filters.values
  );
  return result.rows;
}

export async function stockValueByCategory(
  query: ReportQuery
): Promise<Array<{ label: string; value: number }>> {
  const filters = new Filters();
  filters.add((p) => `p.category_id = ${p}`, query.category_id);
  filters.add((p) => `p.supplier_id = ${p}`, query.supplier_id);

  const result = await pool.query<{ label: string; value: number }>(
    `SELECT c.name AS label, COALESCE(SUM(p.quantity_in_stock * p.unit_price), 0) AS value
       FROM products p JOIN categories c ON c.id = p.category_id
       ${filters.where()}
      GROUP BY c.name ORDER BY c.name`,
    filters.values
  );
  return result.rows;
}

export async function lowStock(query: ReportQuery): Promise<Row[]> {
  const filters = new Filters();
  filters.raw(`p.status = 'active'`);
  filters.raw(`p.quantity_in_stock <= p.min_stock_level`);
  filters.add((p) => `p.supplier_id = ${p}`, query.supplier_id);

  const result = await pool.query<Row>(
    `SELECT p.name AS product,
            p.sku,
            s.name AS supplier,
            p.quantity_in_stock AS in_stock,
            p.min_stock_level AS min_level,
            (p.min_stock_level - p.quantity_in_stock) AS shortfall,
            GREATEST(p.min_stock_level * 2 - p.quantity_in_stock, 1) AS suggested_order
       FROM products p JOIN suppliers s ON s.id = p.supplier_id
       ${filters.where()}
      ORDER BY shortfall DESC, p.name`,
    filters.values
  );
  return result.rows;
}

export async function movements(query: ReportQuery): Promise<Row[]> {
  const filters = new Filters();
  filters.add((p) => `m.product_id = ${p}`, query.product_id);
  filters.add((p) => `m.type = ${p}`, query.movement_type);
  filters.add((p) => `m.reason = ${p}`, query.reason);
  filters.add((p) => `m.created_at >= ${p}::date`, query.date_from);
  filters.add((p) => `m.created_at < (${p}::date + INTERVAL '1 day')`, query.date_to);
  filters.add((p) => `p.supplier_id = ${p}`, query.supplier_id);
  filters.add((p) => `p.category_id = ${p}`, query.category_id);

  const result = await pool.query<Row>(
    `SELECT to_char(m.created_at, 'YYYY-MM-DD HH24:MI') AS date,
            p.name AS product,
            p.sku,
            m.type,
            m.reason,
            m.quantity_change AS change,
            m.balance_after,
            m.reference,
            u.name AS "user"
       FROM stock_movements m
       JOIN products p ON p.id = m.product_id
       JOIN users    u ON u.id = m.user_id
       ${filters.where()}
      ORDER BY m.created_at DESC, m.id DESC
      LIMIT 2000`,
    filters.values
  );
  return result.rows;
}

export async function movementTrend(
  query: ReportQuery
): Promise<Array<{ label: string; value: number; secondary: number }>> {
  const filters = new Filters();
  filters.add((p) => `m.product_id = ${p}`, query.product_id);
  filters.add((p) => `m.created_at >= ${p}::date`, query.date_from);
  filters.add((p) => `m.created_at < (${p}::date + INTERVAL '1 day')`, query.date_to);

  const result = await pool.query<{ label: string; value: number; secondary: number }>(
    `SELECT to_char(m.created_at, 'YYYY-MM-DD') AS label,
            COALESCE(SUM(CASE WHEN m.type = 'IN'  THEN m.quantity_change ELSE 0 END), 0)::int AS value,
            COALESCE(SUM(CASE WHEN m.type = 'OUT' THEN -m.quantity_change ELSE 0 END), 0)::int AS secondary
       FROM stock_movements m
       ${filters.where()}
      GROUP BY 1 ORDER BY 1`,
    filters.values
  );
  return result.rows;
}

export async function purchaseOrders(query: ReportQuery): Promise<Row[]> {
  const filters = new Filters();
  filters.add((p) => `po.supplier_id = ${p}`, query.supplier_id);
  filters.add((p) => `po.status = ${p}`, query.status);
  filters.add((p) => `po.order_date >= ${p}::date`, query.date_from);
  filters.add((p) => `po.order_date <= ${p}::date`, query.date_to);

  const result = await pool.query<Row>(
    `SELECT po.po_number,
            s.name AS supplier,
            to_char(po.order_date, 'YYYY-MM-DD') AS order_date,
            po.status,
            (SELECT COUNT(*)::int FROM purchase_order_items i WHERE i.purchase_order_id = po.id) AS lines,
            po.total_amount AS total,
            COALESCE(au.name, '—') AS approved_by
       FROM purchase_orders po
       JOIN suppliers s ON s.id = po.supplier_id
       LEFT JOIN users au ON au.id = po.approved_by
       ${filters.where()}
      ORDER BY po.order_date DESC, po.id DESC`,
    filters.values
  );
  return result.rows;
}

export async function spendBySupplier(
  query: ReportQuery
): Promise<Array<{ label: string; value: number }>> {
  const filters = new Filters();
  filters.raw(`po.status IN ('approved', 'shipped', 'partially_received', 'received')`);
  filters.add((p) => `po.supplier_id = ${p}`, query.supplier_id);
  filters.add((p) => `po.order_date >= ${p}::date`, query.date_from);
  filters.add((p) => `po.order_date <= ${p}::date`, query.date_to);

  const result = await pool.query<{ label: string; value: number }>(
    `SELECT s.name AS label, COALESCE(SUM(po.total_amount), 0) AS value
       FROM purchase_orders po JOIN suppliers s ON s.id = po.supplier_id
       ${filters.where()}
      GROUP BY s.name ORDER BY value DESC LIMIT 8`,
    filters.values
  );
  return result.rows;
}
