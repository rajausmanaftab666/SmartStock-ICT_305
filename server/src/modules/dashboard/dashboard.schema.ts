/**
 * The dashboard endpoints take no parameters: each is scoped entirely by the
 * session's role. There is nothing to validate, so this file exists only to
 * keep every module's shape consistent.
 */
export type {
  AdminDashboard,
  ManagerDashboard,
  StaffDashboard,
  SupplierDashboard,
} from '@shared';
