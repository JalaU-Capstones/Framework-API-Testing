const { boundedProfile } = require('../../../src/utils/loadProfiles');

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

function validateRun({
  profileName,
  endpoints,
  maxSamples,
  deadlineMs,
  maxLatencyMs,
}) {
  const profile = boundedProfile(
    profileName || process.env.PERFORMANCE_PROFILE || 'ramp-up'
  );
  if (
    !Array.isArray(endpoints) ||
    !endpoints.length ||
    endpoints.some(({ name, path }) => !name || !path) ||
    new Set(endpoints.map(({ name }) => name)).size !== endpoints.length
  ) {
    throw new TypeError('Board performance endpoints require names and paths');
  }
  const maximum = profile.requestsPerStep * profile.rampSteps.length;
  if (
    maxSamples !== undefined &&
    (!Number.isInteger(maxSamples) || maxSamples < 1 || maxSamples > maximum)
  ) {
    throw new TypeError(`maxSamples must be between 1 and ${maximum}`);
  }
  for (const [name, value] of [
    ['deadlineMs', deadlineMs],
    ['maxLatencyMs', maxLatencyMs],
  ]) {
    if (value !== undefined && (!Number.isFinite(value) || value <= 0))
      throw new TypeError(`${name} must be positive`);
  }
  return {
    profile,
    profileName: profile.name,
    maxSamples: maxSamples ?? maximum,
    deadlineMs: deadlineMs ?? 60000,
    maxLatencyMs: maxLatencyMs ?? 5000,
  };
}

module.exports = { rateLimitReport, safeRateHeaders, validateRun };
