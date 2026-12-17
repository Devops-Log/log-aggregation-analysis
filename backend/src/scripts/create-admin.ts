import mongoose from 'mongoose';
import { env } from '../config/env';
import { User } from '../models/User';

type AdminInput = { name: string; email: string; password: string };

export function validateAdminInput(value: unknown): AdminInput {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    throw new Error('Expected a JSON object.');
  }
  const input = value as Record<string, unknown>;
  if (typeof input.name !== 'string' || typeof input.email !== 'string' || typeof input.password !== 'string') {
    throw new Error('Name, email and password are required.');
  }
  const name = input.name.trim();
  const email = input.email.trim().toLowerCase();
  if (name.length < 1 || name.length > 100) throw new Error('Invalid name.');
  if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new Error('Invalid email.');
  if (input.password.length < 16 || Buffer.byteLength(input.password, 'utf8') > 72) {
    throw new Error('Password must contain at least 16 characters and at most 72 UTF-8 bytes.');
  }
  return { name, email, password: input.password };
}

async function readInput(): Promise<unknown> {
  let data = '';
  for await (const chunk of process.stdin) {
    data += chunk.toString();
    if (Buffer.byteLength(data, 'utf8') > 4096) throw new Error('Input is too large.');
  }
  return JSON.parse(data) as unknown;
}

async function main(): Promise<void> {
  if (process.env.NODE_ENV !== 'production' || env.NODE_ENV !== 'production') {
    throw new Error('Explicit production configuration is required.');
  }
  if (process.argv.length !== 2) throw new Error('Command-line arguments are not accepted.');
  const input = validateAdminInput(await readInput());

  try {
    await mongoose.connect(env.MONGO_URI, { serverSelectionTimeoutMS: 5000 });
    if (await User.exists({ role: 'admin' })) throw new Error('An administrator already exists.');
    if (await User.exists({ email: input.email })) throw new Error('Account already exists.');
    await User.create({ ...input, role: 'admin' });
    process.stdout.write('Administrator provisioned.\n');
  } finally {
    await mongoose.disconnect();
  }
}

if (require.main === module) {
  main().catch((error: unknown) => {
    const message = error instanceof Error && [
      'Expected a JSON object.', 'Name, email and password are required.',
      'Invalid name.', 'Invalid email.',
      'Password must contain at least 16 characters and at most 72 UTF-8 bytes.',
      'Input is too large.', 'Explicit production configuration is required.',
      'Command-line arguments are not accepted.', 'An administrator already exists.',
      'Account already exists.',
    ].includes(error.message) ? error.message : 'Provisioning failed.';
    process.stderr.write(`${message}\n`);
    process.exitCode = 1;
  });
}
