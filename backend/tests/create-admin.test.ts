import { describe, expect, it } from 'vitest';
import { validateAdminInput } from '../src/scripts/create-admin';

describe('administrator input validation', () => {
  it('normalizes email and preserves the password', () => {
    expect(validateAdminInput({ name: ' Admin ', email: ' ADMIN@EXAMPLE.COM ', password: 'a'.repeat(16) }))
      .toEqual({ name: 'Admin', email: 'admin@example.com', password: 'a'.repeat(16) });
  });

  it('rejects short and over 72-byte passwords', () => {
    expect(() => validateAdminInput({ name: 'Admin', email: 'a@example.com', password: 'short' })).toThrow();
    expect(() => validateAdminInput({ name: 'Admin', email: 'a@example.com', password: 'é'.repeat(37) })).toThrow();
  });
});
