import { Router } from 'express';
import { asyncHandler } from '../../middleware/asyncHandler';
import { requireAuth } from '../../middleware/requireAuth';
import { requireRole } from '../../middleware/requireRole';
import * as controller from './dashboard.controller';

export const dashboardRoutes = Router();

dashboardRoutes.use(requireAuth);

// One endpoint per role, each guarded to that role: a staff session cannot
// read the manager's spend figures by changing the URL.
dashboardRoutes.get('/admin', requireRole('admin'), asyncHandler(controller.admin));
dashboardRoutes.get('/staff', requireRole('staff'), asyncHandler(controller.staff));
dashboardRoutes.get('/manager', requireRole('manager'), asyncHandler(controller.manager));
dashboardRoutes.get('/supplier', requireRole('supplier'), asyncHandler(controller.supplier));
