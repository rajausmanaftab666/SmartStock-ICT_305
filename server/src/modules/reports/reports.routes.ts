import { Router } from 'express';
import { asyncHandler } from '../../middleware/asyncHandler';
import { requireAuth } from '../../middleware/requireAuth';
import { requireRole } from '../../middleware/requireRole';
import * as controller from './reports.controller';

export const reportRoutes = Router();

// §6.9 — reporting is for administrators and managers. Staff work the floor;
// they do not read spend figures.
reportRoutes.use(requireAuth, requireRole('admin', 'manager'));

// One endpoint, four reports, chosen by ?type= — the four §6.9 paths are kept
// as aliases so the documented API surface still resolves.
reportRoutes.get('/', asyncHandler(controller.run));

for (const type of ['stock-levels', 'low-stock', 'stock-movements', 'purchase-orders']) {
  reportRoutes.get(`/${type}`, (req, _res, next) => {
    req.query.type = type;
    next();
  }, asyncHandler(controller.run));
}
