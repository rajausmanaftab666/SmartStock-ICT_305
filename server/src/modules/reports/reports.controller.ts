import type { Request, Response } from 'express';
import { csvFilename, toCsv } from './csv';
import * as service from './reports.service';
import { reportQuerySchema } from './reports.schema';

export async function run(req: Request, res: Response): Promise<void> {
  const query = reportQuerySchema.parse(req.query);
  const report = await service.run(query);

  if (query.format === 'csv') {
    const filename = csvFilename(report.type);
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    // A BOM so Excel opens UTF-8 correctly on Windows.
    res.send(`﻿${toCsv(report.columns, report.rows)}`);
    return;
  }

  res.json({ report });
}
