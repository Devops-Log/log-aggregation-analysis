/**
 * Central security settings.
 *
 * Values are read lazily (at call time, not import time) so that
 * `dotenv.config()` in server.ts has already run when they are used.
 *
 * REQUIRE_STRONG_SECRETS=true (set by docker-compose.azure.yml) turns on
 * production checks: the server refuses to start with the built-in
 * development JWT secret, and no default admin account with a well-known
 * password is ever created.
 */

const DEV_JWT_SECRET = 'centrallog_devops_secret_jwt_2026';
const DEV_ADMIN_PASSWORD = 'password123';
const MIN_JWT_SECRET_LENGTH = 32;
const MIN_ADMIN_PASSWORD_LENGTH = 12;

export const isStrictMode = (): boolean => process.env.REQUIRE_STRONG_SECRETS === 'true';

export const getJwtSecret = (): string => process.env.JWT_SECRET || DEV_JWT_SECRET;

/** Throws if production secrets are missing or weak (strict mode only). */
export const assertProductionSecrets = (): void => {
  if (!isStrictMode()) return;

  const secret = process.env.JWT_SECRET;
  if (!secret || secret === DEV_JWT_SECRET || secret.length < MIN_JWT_SECRET_LENGTH) {
    throw new Error(
      `JWT_SECRET must be set to a unique value of at least ${MIN_JWT_SECRET_LENGTH} characters when REQUIRE_STRONG_SECRETS=true`
    );
  }
};

export interface BootstrapAdmin {
  email: string;
  password: string;
  isDevDefault: boolean;
}

/**
 * Credentials for the bootstrap admin account created on an empty database.
 * Returns null in strict mode when SEED_ADMIN_PASSWORD is missing or weak,
 * so a public deployment never gets the well-known demo password.
 */
export const getBootstrapAdmin = (): BootstrapAdmin | null => {
  const email = process.env.SEED_ADMIN_EMAIL || 'admin@centrallog.local';
  const password = process.env.SEED_ADMIN_PASSWORD;

  if (password && password.length >= MIN_ADMIN_PASSWORD_LENGTH && password !== DEV_ADMIN_PASSWORD) {
    return { email, password, isDevDefault: false };
  }

  if (isStrictMode()) {
    return null;
  }

  return { email, password: DEV_ADMIN_PASSWORD, isDevDefault: true };
};
