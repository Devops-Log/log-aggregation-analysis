import mongoose from 'mongoose';

const PING_TIMEOUT_MS = 1000;
let pendingPing: Promise<boolean> | undefined;
let operationInFlight = false;

export function databaseReady(): Promise<boolean> {
  if (mongoose.connection.readyState !== 1 || !mongoose.connection.db) {
    return Promise.resolve(false);
  }

  if (!pendingPing && !operationInFlight) {
    operationInFlight = true;
    const ping = Promise.resolve().then(() => mongoose.connection.db!.admin().ping({ maxTimeMS: PING_TIMEOUT_MS }))
      .then(() => true, () => false);
    let timer: ReturnType<typeof setTimeout>;
    pendingPing = Promise.race([
      ping,
      new Promise<boolean>((resolve) => {
        timer = setTimeout(() => resolve(false), PING_TIMEOUT_MS);
      }),
    ]).finally(() => {
      clearTimeout(timer);
    });
    const result = pendingPing;
    void ping.then(() => {
      operationInFlight = false;
      if (pendingPing === result) pendingPing = undefined;
    });
  }

  return pendingPing ?? Promise.resolve(false);
}
