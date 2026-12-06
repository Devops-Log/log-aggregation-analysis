import { NextFunction, Request, Response } from 'express';
import {
  ExportFormat,
  generateExportPayload,
  previewExportLogs,
} from '../services/exportService';
import { AppError } from '../utils/AppError';

export const previewReportExport = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const preview = await previewExportLogs({
      applicationId: req.query.applicationId as string | undefined,
      level: req.query.level as string | undefined,
      environment: req.query.environment as string | undefined,
      search: req.query.search as string | undefined,
      from: req.query.from as string | undefined,
      to: req.query.to as string | undefined,
    });

    res.json({
      success: true,
      ...preview,
    });
  } catch (error) {
    next(error);
  }
};

export const exportReportLogs = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const rawFormat = ((req.query.format as string) || 'csv').toLowerCase();
    if (rawFormat !== 'csv' && rawFormat !== 'json') {
      next(new AppError('Invalid export format. Use "csv" or "json".', 400));
      return;
    }

    const result = await generateExportPayload(rawFormat as ExportFormat, {
      applicationId: req.query.applicationId as string | undefined,
      level: req.query.level as string | undefined,
      environment: req.query.environment as string | undefined,
      search: req.query.search as string | undefined,
      from: req.query.from as string | undefined,
      to: req.query.to as string | undefined,
      limit: req.query.limit ? Number(req.query.limit) : undefined,
    });

    res.setHeader('Content-Type', result.contentType);
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="${result.filename}"`
    );
    res.status(200).send(result.body);
  } catch (error) {
    next(error);
  }
};
