const REDACTED = '[REDACTED]';

const SENSITIVE_KEY =
  /(?:authorization|proxy-authorization|api[-_]?key|access[-_]?token|token|secret|password|credential|cookie|headers|^key$)/i;

const SENSITIVE_CONTAINER =
  /^(?:(?:request|response)[-_]?)?(?:body|params|data)$/i;

const SECRET_ASSIGNMENT =
  /((?:api[-_]?key|access[-_]?token|token|secret|password|authorization|cookie|key)\s*["']?\s*[:=]\s*["']?)([^"',}\s&;]+)/gi;

const AUTH_SCHEME = /\b(?:Bearer|Basic)\s+[A-Za-z0-9._~+/-]+=*/gi;

const JWT = /\beyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\b/g;
function redactKnownSecrets(value) {
  let sanitized = value;

  ['TRELLO_API_KEY', 'TRELLO_TOKEN'].forEach((name) => {
    const secret = process.env[name];

    if (secret) {
      sanitized = sanitized.split(secret).join(REDACTED);
    }
  });

  return sanitized
    .replace(AUTH_SCHEME, REDACTED)
    .replace(SECRET_ASSIGNMENT, `$1${REDACTED}`)
    .replace(JWT, REDACTED);
}

function sanitizeLogValue(value, seen = new WeakSet()) {
  if (typeof value === 'string') {
    return redactKnownSecrets(value);
  }

  if (
    value === null ||
    typeof value === 'number' ||
    typeof value === 'boolean'
  ) {
    return value;
  }

  if (typeof value !== 'object') {
    return String(value);
  }

  if (Buffer.isBuffer(value) || ArrayBuffer.isView(value)) {
    return '[BINARY DATA OMITTED]';
  }

  if (seen.has(value)) {
    return '[CIRCULAR]';
  }

  seen.add(value);

  if (Array.isArray(value)) {
    return value.map((item) => sanitizeLogValue(item, seen));
  }

  return Object.fromEntries(
    Object.entries(value).map(([key, item]) => [
      key,
      SENSITIVE_KEY.test(key)
        ? REDACTED
        : SENSITIVE_CONTAINER.test(key)
          ? REDACTED
          : sanitizeLogValue(item, seen),
    ])
  );
}

module.exports = { sanitizeLogValue };
