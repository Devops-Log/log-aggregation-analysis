import { NextFunction, Request, Response } from 'express';
import mongoose from 'mongoose';
import { Application, IApplication } from '../models/Application';
import { generateApiKey } from '../utils/apiKey';
import { AppError } from '../utils/AppError';
import {
  CreateApplicationInput,
  UpdateApplicationInput,
} from '../validators/applicationValidator';

function serializeApplication(app: IApplication) {
  const ownerValue = app.owner as unknown as
    | { _id?: mongoose.Types.ObjectId; name?: string; email?: string }
    | mongoose.Types.ObjectId;

  const owner =
    ownerValue &&
    typeof ownerValue === 'object' &&
    'email' in ownerValue &&
    ownerValue._id
      ? {
          id: ownerValue._id.toString(),
          name: ownerValue.name || '',
          email: ownerValue.email || '',
        }
      : String(app.owner);

  return {
    id: app._id.toString(),
    name: app.name,
    environment: app.environment,
    description: app.description,
    owner,
    apiKeyPrefix: app.apiKeyPrefix,
    isActive: app.isActive,
    lastUsedAt: app.lastUsedAt ?? null,
    createdAt: app.createdAt,
    updatedAt: app.updatedAt,
  };
}

function assertValidObjectId(id: string): void {
  if (!mongoose.Types.ObjectId.isValid(id)) {
    throw new AppError('Invalid application ID format', 400);
  }
}

export const listApplications = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const filter: Record<string, unknown> = {};
    const environment = req.query.environment as string | undefined;
    const isActive = req.query.isActive as string | undefined;
    const search = req.query.search as string | undefined;

    if (environment && environment !== 'ALL') {
      filter.environment = environment;
    }

    if (isActive === 'true' || isActive === 'false') {
      filter.isActive = isActive === 'true';
    }

    if (search && search.trim()) {
      const escaped = search.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      filter.$or = [
        { name: { $regex: escaped, $options: 'i' } },
        { description: { $regex: escaped, $options: 'i' } },
      ];
    }

    const applications = await Application.find(filter)
      .populate('owner', 'name email')
      .sort({ createdAt: -1 });

    res.json({
      success: true,
      applications: applications.map(serializeApplication),
    });
  } catch (error) {
    next(error);
  }
};

export const getApplicationById = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const id = String(req.params.id);
    assertValidObjectId(id);

    const application = await Application.findById(id).populate(
      'owner',
      'name email'
    );
    if (!application) {
      next(new AppError('Application not found', 404));
      return;
    }

    res.json({
      success: true,
      application: serializeApplication(application),
    });
  } catch (error) {
    next(error);
  }
};

export const createApplication = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    if (!req.user) {
      next(new AppError('Authentication required', 401));
      return;
    }

    const { name, environment, description } =
      req.body as CreateApplicationInput;

    const existing = await Application.findOne({ name, environment });
    if (existing) {
      next(
        new AppError(
          `Application "${name}" already exists in ${environment} environment`,
          409
        )
      );
      return;
    }

    const { rawKey, apiKeyHash, apiKeyPrefix } = generateApiKey();

    const application = await Application.create({
      name,
      environment,
      description,
      owner: req.user.id,
      apiKeyHash,
      apiKeyPrefix,
      isActive: true,
    });

    await application.populate('owner', 'name email');

    res.status(201).json({
      success: true,
      message: 'Application registered. Store this API key securely; it will not be shown again.',
      application: serializeApplication(application),
      apiKey: rawKey,
    });
  } catch (error) {
    next(error);
  }
};

export const updateApplication = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const id = String(req.params.id);
    assertValidObjectId(id);

    const application = await Application.findById(id);
    if (!application) {
      next(new AppError('Application not found', 404));
      return;
    }

    const { name, environment, description, isActive } =
      req.body as UpdateApplicationInput;

    if (name !== undefined) application.name = name;
    if (environment !== undefined) application.environment = environment;
    if (description !== undefined) application.description = description;
    if (isActive !== undefined) application.isActive = isActive;

    await application.save();
    await application.populate('owner', 'name email');

    res.json({
      success: true,
      message: 'Application updated successfully',
      application: serializeApplication(application),
    });
  } catch (error) {
    next(error);
  }
};

export const rotateApplicationKey = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const id = String(req.params.id);
    assertValidObjectId(id);

    const application = await Application.findById(id);
    if (!application) {
      next(new AppError('Application not found', 404));
      return;
    }

    const { rawKey, apiKeyHash, apiKeyPrefix } = generateApiKey();
    application.apiKeyHash = apiKeyHash;
    application.apiKeyPrefix = apiKeyPrefix;

    await application.save();
    await application.populate('owner', 'name email');

    res.json({
      success: true,
      message: 'API key rotated. Store this new key securely; it will not be shown again.',
      application: serializeApplication(application),
      apiKey: rawKey,
    });
  } catch (error) {
    next(error);
  }
};

export const deleteApplication = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const id = String(req.params.id);
    assertValidObjectId(id);

    const deleted = await Application.findByIdAndDelete(id);
    if (!deleted) {
      next(new AppError('Application not found', 404));
      return;
    }

    res.json({
      success: true,
      message: 'Application deleted successfully',
    });
  } catch (error) {
    next(error);
  }
};
