import type { PurchaseOrder, Role, StatusCount } from '@shared';
import { pool, type Queryable } from '../../config/db';

const db: Queryable = pool;

export async function countUsersByRole(): Promise<Array<{ role: Role; count: number }>> {
  const result = await db.query<{ role: Role; count: number }>(
    `SELECT role, COUNT(*)::int AS count FROM users GROUP BY role ORDER BY role`
  );
  return result.rows;
}

export async function counts(): Promise<{
  users_total: number;
  active_suppliers: number;
  total_suppliers: number;
  total_products: number;
  active_products: number;
  low_stock_count: number;
}> {
  const result = await db.query<{
    users_total: number;
    active_suppliers: number;
    total_suppliers: number;
    total_products: number;
    active_products: number;
    low_stock_count: number;
  }>(
    `SELECT (SELECT COUNT(*)::int FROM users) AS users_total,
            (SELECT COUNT(*)::int FROM suppliers WHERE status = 'active') AS active_suppliers,
            (SELECT COUNT(*)::int FROM suppliers) AS total_suppliers,
            (SELECT COUNT(*)::int FROM products) AS total_products,
            (SELECT COUNT(*)::int FROM products WHERE status = 'active') AS active_products,
            (SELECT COUNT(*)::int FROM products
              WHERE status = 'active' AND quantity_in_stock <= min_stock_level) AS low_stock_count`
  );
  return result.rows[0];
}

export async function ordersByStatus(): Promise<StatusCount[]> {
  const result = await db.query<StatusCount>(
    `SELECT status, COUNT(*)::int AS count FROM purchase_orders GROUP BY status ORDER BY status`
  );
  return result.rows;
}

export async function orderCounts(userId?: number): Promise<{
  my_drafts: number;
  pending_approval: number;
  awaiting_receipt: number;
}> {
  const result = await db.query<{
    my_drafts: number;
    pending_approval: number;
    awaiting_receipt: number;
  }>(
    `SELECT (SELECT COUNT(*)::int FROM purchase_orders
              WHERE status = 'draft' AND ($1::int IS NULL OR created_by = $1)) AS my_drafts,
            (SELECT COUNT(*)::int FROM purchase_orders WHERE status = 'pending_approval') AS pending_approval,
            (SELECT COUNT(*)::int FROM purchase_orders
              WHERE status IN ('approved', 'shipped', 'partially_received')) AS awaiting_receipt`,
    [userId ?? null]
  );
  return result.rows[0];
}

export async function inventoryValue(): Promise<number> {
  const result = await db.query<{ value: number }>(
    `SELECT COALESCE(SUM(quantity_in_stock * unit_price), 0) AS value FROM products`
  );
  return result.rows[0].value;
}

export async function topShortfalls(
  limit: number
): Promise<Array<{ sku: string; name: string; shortfall: number }>> {
  const result = await db.query<{ sku: string; name: string; shortfall: number }>(
    `SELECT sku, name, (min_stock_level - quantity_in_stock) AS shortfall
       FROM products
      WHERE status = 'active' AND quantity_in_stock <= min_stock_level
      ORDER BY shortfall DESC, name
      LIMIT $1`,
    [limit]
  );
  return result.rows;
}

/** Orders decided this calendar month, and what they came to. */
export async function monthlyApprovals(): Promise<{ approved: number; spend: number }> {
  const result = await db.query<{ approved: number; spend: number }>(
    `SELECT COUNT(*)::int AS approved,
            COALESCE(SUM(total_amount), 0) AS spend
       FROM purchase_orders
      WHERE approved_at >= date_trunc('month', NOW())
        AND status <> 'rejected'`
  );
  return result.rows[0];
}

export async function spendBySupplier(
  limit: number
): Promise<Array<{ supplier_name: string; total: number }>> {
  const result = await db.query<{ supplier_name: string; total: number }>(
    `SELECT s.name AS supplier_name, COALESCE(SUM(po.total_amount), 0) AS total
       FROM purchase_orders po
       JOIN suppliers s ON s.id = po.supplier_id
      WHERE po.status IN ('approved', 'shipped', 'partially_received', 'received')
        AND po.order_date >= (CURRENT_DATE - INTERVAL '60 days')
      GROUP BY s.id, s.name
      ORDER BY total DESC
      LIMIT $1`,
    [limit]
  );
  return result.rows;
}

/**
 * IN and OUT totals per day for the last 30 days. OUT is negated so both
 * series are positive magnitudes for the chart.
 */
export async function movementTrend(): Promise<
  Array<{ day: string; in_qty: number; out_qty: number }>
> {
  const result = await db.query<{ day: string; in_qty: number; out_qty: number }>(
    `SELECT to_char(created_at AT TIME ZONE 'UTC', 'YYYY-MM-DD') AS day,
            COALESCE(SUM(CASE WHEN type = 'IN'  THEN quantity_change ELSE 0 END), 0)::int AS in_qty,
            COALESCE(SUM(CASE WHEN type = 'OUT' THEN -quantity_change ELSE 0 END), 0)::int AS out_qty
       FROM stock_movements
      WHERE created_at >= NOW() - INTERVAL '30 days'
      GROUP BY 1
      ORDER BY 1`
  );
  return result.rows;
}

const SELECT_ORDER_SUMMARY = `
  SELECT po.id, po.po_number, po.supplier_id, s.name AS supplier_name,
         s.contact_person AS supplier_contact, s.email AS supplier_email,
         s.lead_time_days AS supplier_lead_time_days,
         po.status, po.order_date, po.expected_date, po.total_amount, po.notes,
         po.created_by, cu.name AS created_by_name,
         po.approved_by, au.name AS approved_by_name, po.approved_at,
         po.rejection_reason, po.submitted_at, po.shipped_at, po.received_at, po.created_at,
         (SELECT COUNT(*)::int FROM purchase_order_items i WHERE i.purchase_order_id = po.id) AS line_count,
         (SELECT COALESCE(SUM(i.quantity), 0)::int FROM purchase_order_items i WHERE i.purchase_order_id = po.id) AS units_ordered,
         (SELECT COALESCE(SUM(i.received_quantity), 0)::int FROM purchase_order_items i WHERE i.purchase_order_id = po.id) AS units_received
    FROM purchase_orders po
    JOIN suppliers s ON s.id = po.supplier_id
    JOIN users    cu ON cu.id = po.created_by
    LEFT JOIN users au ON au.id = po.approved_by
`;

export async function pendingApprovals(limit: number): Promise<PurchaseOrder[]> {
  const result = await db.query<PurchaseOrder>(
    `${SELECT_ORDER_SUMMARY}
      WHERE po.status = 'pending_approval'
      ORDER BY po.submitted_at NULLS LAST, po.id
      LIMIT $1`,
    [limit]
  );
  return result.rows;
}

/** BR11 — the supplier dashboard only ever counts its own released orders. */
export async function supplierSummary(supplierId: number): Promise<{
  new_orders: number;
  shipped: number;
  completed_this_month: number;
}> {
  const result = await db.query<{
    new_orders: number;
    shipped: number;
    completed_this_month: number;
  }>(
    `SELECT COUNT(*) FILTER (WHERE status = 'approved')::int AS new_orders,
            COUNT(*) FILTER (WHERE status = 'shipped')::int AS shipped,
            COUNT(*) FILTER (
              WHERE status = 'received' AND received_at >= date_trunc('month', NOW())
            )::int AS completed_this_month
       FROM purchase_orders
      WHERE supplier_id = $1`,
    [supplierId]
  );
  return result.rows[0];
}

export async function supplierRecentOrders(
  supplierId: number,
  limit: number
): Promise<PurchaseOrder[]> {
  const result = await db.query<PurchaseOrder>(
    `${SELECT_ORDER_SUMMARY}
      WHERE po.supplier_id = $1
        AND po.status NOT IN ('draft', 'pending_approval', 'rejected')
      ORDER BY po.order_date DESC, po.id DESC
      LIMIT $2`,
    [supplierId, limit]
  );
  return result.rows;
}
