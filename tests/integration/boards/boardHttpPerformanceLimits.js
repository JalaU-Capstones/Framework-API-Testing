const SAFE_HEADERS = new Set([
  'retry-after',
  'x-rate-limit-remaining',
  'x-rate-limit-reset',
  'x-rate-limit-api-token',
  'x-rate-limit-api-key',
]);
const RATE_ERRORS = new Set([
  'RATE_LIMIT_EXCEEDED',
  'API_RATE_LIMIT_EXCEEDED',
  'TOO_MANY_REQUESTS',
]);

function safeRateHeaders(headers = {}) {
  return Object.fromEntries(
    Object.entries(headers).flatMap(([rawName, rawValue]) => {
      const name = rawName.toLowerCase();
      if (!SAFE_HEADERS.has(name)) return [];
      if (name.includes('api-key') || name.includes('api-token'))
        return [[name, '[redacted]']];
      const value = String(rawValue);
      if (/^\d+(?:\.\d+)?$/.test(value)) return [[name, value]];
      return name === 'retry-after' && Number.isFinite(Date.parse(value))
        ? [[name, new Date(value).toUTCString()]]
        : [];
    })
  );
}

function rateLimitReport(response, intervalMs) {
  const headers = safeRateHeaders(response.headers);
  const retry = headers['retry-after'];
  const seconds = Number(retry);
  const retryMs = Number.isFinite(seconds)
    ? seconds * 1000
    : Math.max(0, Date.parse(retry) - Date.now()) || 0;
  return {
    status: 429,
    error: RATE_ERRORS.has(response.data?.error)
      ? response.data.error
      : 'UNKNOWN_RATE_LIMIT_ERROR',
    headers,
    backoffMs: Math.max(10000, intervalMs, retryMs),
  };
}
module.exports = { rateLimitReport, safeRateHeaders };
