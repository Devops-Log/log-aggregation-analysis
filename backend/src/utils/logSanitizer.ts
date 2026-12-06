const SENSITIVE_KEY_PATTERN =
  /(password|passwd|secret|token|authorization|cookie|api[-_]?key|private[-_]?key|access[-_]?key)/i;

const REDACTED_VALUE = '[REDACTED]';

function sanitizeMetadataNode(value: unknown, depth = 0): unknown {
  if (depth > 12 || value === null || value === undefined) {
    return value;
  }

  if (Array.isArray(value)) {
    return value.map((item) => sanitizeMetadataNode(item, depth + 1));
  }

  if (typeof value === 'object' && !(value instanceof Date)) {
    const input = value as Record<string, unknown>;
    const clean: Record<string, unknown> = {};

    for (const [key, val] of Object.entries(input)) {
      if (key.startsWith('$') || key.includes('.')) {
        continue;
      }
      if (SENSITIVE_KEY_PATTERN.test(key)) {
        clean[key] = REDACTED_VALUE;
      } else {
        clean[key] = sanitizeMetadataNode(val, depth + 1);
      }
    }
    return clean;
  }

  return value;
}

export function sanitizeLogMetadata(
  metadata?: Record<string, unknown>
): Record<string, unknown> {
  if (!metadata || typeof metadata !== 'object') {
    return {};
  }
  return sanitizeMetadataNode(metadata) as Record<string, unknown>;
}

export function sanitizeLogMessage(message: string): string {
  return message
    .replace(/\bBearer\s+[A-Za-z0-9\-._~+/]+=*/gi, 'Bearer [REDACTED]')
    .replace(/\bcl_live_[a-f0-9]{32}\b/gi, 'cl_live_[REDACTED]');
}
