import type {
  AdminDashboard,
  AuthUser,
  ManagerDashboard,
  StaffDashboard,
  SupplierDashboard,
} from '@shared';
import { forbidden } from '../../types/errors';
import * as movementsService from '../movements/movements.service';
import * as repo from './dashboard.repo';

const RECENT_MOVEMENTS = 5;

export async function admin(): Promise<AdminDashboard> {
  const [counts, usersByRole, ordersByStatus, orderCounts, recentMovements] = await Promise.all([
    repo.counts(),
    repo.countUsersByRole(),
    repo.ordersByStatus(),
    repo.orderCounts(),
    movementsService.recent(RECENT_MOVEMENTS),
  ]);

  return {
    users_total: counts.users_total,
    users_by_role: usersByRole,
    active_suppliers: counts.active_suppliers,
    total_suppliers: counts.total_suppliers,
    total_products: counts.total_products,
    active_products: counts.active_products,
    low_stock_count: counts.low_stock_count,
    pending_approval: orderCounts.pending_approval,
    awaiting_receipt: orderCounts.awaiting_receipt,
    orders_by_status: ordersByStatus,
    recent_movements: recentMovements,
  };
}

export async function staff(user: AuthUser): Promise<StaffDashboard> {
  const [counts, orderCounts, recentMovements, shortfalls] = await Promise.all([
    repo.counts(),
    // "My drafts" means this user's drafts, not everyone's.
    repo.orderCounts(user.id),
    movementsService.recent(RECENT_MOVEMENTS),
    repo.topShortfalls(5),
  ]);

  return {
    active_products: counts.active_products,
    low_stock_count: counts.low_stock_count,
    my_drafts: orderCounts.my_drafts,
    pending_approval: orderCounts.pending_approval,
    awaiting_receipt: orderCounts.awaiting_receipt,
    recent_movements: recentMovements,
    top_shortfalls: shortfalls,
  };
}

export async function manager(): Promise<ManagerDashboard> {
  const [counts, orderCounts, pendingOrders, value, monthly, spend, trend] = await Promise.all([
    repo.counts(),
    repo.orderCounts(),
    repo.pendingApprovals(10),
    repo.inventoryValue(),
    repo.monthlyApprovals(),
    repo.spendBySupplier(5),
    repo.movementTrend(),
  ]);

  return {
    pending_approval: orderCounts.pending_approval,
    pending_orders: pendingOrders,
    inventory_value: value,
    low_stock_count: counts.low_stock_count,
    approved_this_month: monthly.approved,
    spend_this_month: monthly.spend,
    spend_by_supplier: spend,
    movement_trend: trend,
  };
}

export async function supplier(user: AuthUser): Promise<SupplierDashboard> {
  if (user.supplier_id === null) {
    // BR18 makes this unreachable, but a supplier user without a company would
    // otherwise silently see everything.
    throw forbidden('Your account is not linked to a supplier company.');
  }

  const [summary, recentOrders] = await Promise.all([
    repo.supplierSummary(user.supplier_id),
    repo.supplierRecentOrders(user.supplier_id, RECENT_MOVEMENTS),
  ]);

  return { ...summary, recent_orders: recentOrders };
}
