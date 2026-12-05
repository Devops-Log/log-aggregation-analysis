import mongoose from 'mongoose';
import { AuthenticatedApplication } from '../middleware/apiKeyAuth';
import { ILog, Log } from '../models/Log';
import { IngestLogInput } from '../validators/logValidator';

function buildLogPayload(
  application: AuthenticatedApplication,
  input: IngestLogInput
) {
  return {
    applicationId: new mongoose.Types.ObjectId(application.id),
    service: input.service || application.name,
    environment: input.environment || application.environment,
    level: input.level,
    message: input.message,
    traceId: input.traceId,
    metadata: input.metadata || {},
    timestamp: input.timestamp ? new Date(input.timestamp) : new Date(),
  };
}

export async function ingestSingleLog(
  application: AuthenticatedApplication,
  input: IngestLogInput
): Promise<ILog> {
  const payload = buildLogPayload(application, input);
  return Log.create(payload);
}

export async function ingestBatchLogs(
  application: AuthenticatedApplication,
  inputs: IngestLogInput[]
): Promise<{ insertedCount: number; logs: ILog[] }> {
  const docs = inputs.map((item) => buildLogPayload(application, item));
  const inserted = (await Log.insertMany(docs)) as unknown as ILog[];
  return {
    insertedCount: inserted.length,
    logs: inserted,
  };
}
