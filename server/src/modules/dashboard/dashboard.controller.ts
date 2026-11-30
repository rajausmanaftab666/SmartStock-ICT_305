import type { Request, Response } from 'express';
import { unauthorized } from '../../types/errors';
import * as service from './dashboard.service';

export async function admin(_req: Request, res: Response): Promise<void> {
  res.json(await service.admin());
}

export async function staff(req: Request, res: Response): Promise<void> {
  if (!req.user) throw unauthorized();
  res.json(await service.staff(req.user));
}

export async function manager(_req: Request, res: Response): Promise<void> {
  res.json(await service.manager());
}

export async function supplier(req: Request, res: Response): Promise<void> {
  if (!req.user) throw unauthorized();
  res.json(await service.supplier(req.user));
}
