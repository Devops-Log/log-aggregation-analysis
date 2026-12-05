import { NextFunction, Request, Response } from 'express';
import {
  getAnalyticsSummary,
  getAnalyticsTimeseries,
  getApplicationHealthStats,
  getRecentActivity,
} from '../services/analyticsService';

export const getSummary = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const data = await getAnalyticsSummary({
      range: req.query.range as string | undefined,
      applicationId: req.query.applicationId as string | undefined,
    });

    res.json({
      success: true,
      ...data,
    });
  } catch (error) {
    next(error);
  }
};

export const getTimeseries = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const data = await getAnalyticsTimeseries({
      range: req.query.range as string | undefined,
      applicationId: req.query.applicationId as string | undefined,
    });

    res.json({
      success: true,
      ...data,
    });
  } catch (error) {
    next(error);
  }
};

export const getApplicationsAnalytics = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const data = await getApplicationHealthStats({
      range: req.query.range as string | undefined,
      applicationId: req.query.applicationId as string | undefined,
    });

    res.json({
      success: true,
      ...data,
    });
  } catch (error) {
    next(error);
  }
};

export const getRecentActivityLogs = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const data = await getRecentActivity({
      range: req.query.range as string | undefined,
      applicationId: req.query.applicationId as string | undefined,
      limit: req.query.limit ? Number(req.query.limit) : undefined,
    });

    res.json({
      success: true,
      ...data,
    });
  } catch (error) {
    next(error);
  }
};
