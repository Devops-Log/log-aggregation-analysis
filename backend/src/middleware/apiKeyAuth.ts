import { NextFunction, Request, Response } from 'express';
import { Application, ApplicationEnvironment } from '../models/Application';
import { hashApiKey, isValidApiKeyFormat } from '../utils/apiKey';
import { AppError } from '../utils/AppError';

export interface AuthenticatedApplication {
  id: string;
  name: string;
  environment: ApplicationEnvironment;
  isActive: boolean;
}

declare global {
  namespace Express {
    interface Request {
      application?: AuthenticatedApplication;
    }
  }
}

export const apiKeyAuth = async (
  req: Request,
  _res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const rawKey = req.header('x-api-key')?.trim();

    if (!rawKey) {
      next(new AppError('API key required. Provide X-API-Key header.', 401));
      return;
    }

    if (!isValidApiKeyFormat(rawKey)) {
      next(new AppError('Invalid API key.', 401));
      return;
    }

    const apiKeyHash = hashApiKey(rawKey);
    const application = await Application.findOne({ apiKeyHash });

    if (!application) {
      next(new AppError('Invalid API key.', 401));
      return;
    }

    if (!application.isActive) {
      next(
        new AppError(
          'Forbidden: this application API key is currently disabled.',
          403
        )
      );
      return;
    }

    req.application = {
      id: application._id.toString(),
      name: application.name,
      environment: application.environment,
      isActive: application.isActive,
    };

    // Update lastUsedAt asynchronously without blocking ingestion throughput
    void Application.updateOne(
      { _id: application._id },
      { $set: { lastUsedAt: new Date() } }
    ).catch(() => undefined);

    next();
  } catch (error) {
    next(error);
  }
};
