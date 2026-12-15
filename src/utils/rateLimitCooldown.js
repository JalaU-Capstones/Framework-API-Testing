const RATE_LIMIT_BACKOFF_FLOOR_MS = 10000;

function headerValue(headers, requestedName) {
  const match = Object.entries(headers || {}).find(
    ([name]) => name.toLowerCase() === requestedName
  );
  const value = match?.[1];
  return Array.isArray(value) ? value[0] : value;
}

function retryAfterMs(value, now) {
  if (typeof value !== 'string' && typeof value !== 'number') return null;
  const normalized = String(value).trim();
  if (!normalized) return null;

  const seconds = Number(normalized);
  if (Number.isFinite(seconds) && seconds >= 0) {
    const milliseconds = seconds * 1000;
    return Number.isFinite(milliseconds) ? milliseconds : null;
  }

  const retryAt = Date.parse(normalized);
  return Number.isFinite(retryAt) ? Math.max(0, retryAt - now) : null;
}

function rateLimitBackoffMs(headers = {}, now = Date.now()) {
  const candidates = [];
  const retryAfter = retryAfterMs(headerValue(headers, 'retry-after'), now);
  if (retryAfter !== null) candidates.push(retryAfter);

  for (const [name, multiplier] of [
    ['x-rate-limit-api-token-interval-ms', 1],
    ['x-rate-limit-api-key-interval-ms', 1],
    ['x-rate-limit-api-token-interval', 1000],
    ['x-rate-limit-api-key-interval', 1000],
  ]) {
    const value = headerValue(headers, name);
    if (value === undefined || value === null || String(value).trim() === '')
      continue;
    const seconds = Number(value);
    const milliseconds = seconds * multiplier;
    if (
      Number.isFinite(seconds) &&
      seconds >= 0 &&
      Number.isFinite(milliseconds)
    ) {
      candidates.push(milliseconds);
    }
  }

  return Math.max(RATE_LIMIT_BACKOFF_FLOOR_MS, ...candidates);
}

module.exports = { RATE_LIMIT_BACKOFF_FLOOR_MS, rateLimitBackoffMs };
