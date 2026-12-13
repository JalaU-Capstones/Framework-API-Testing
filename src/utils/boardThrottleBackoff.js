const MINIMUM_BACKOFF_MS = 10000;

function retryAfterMilliseconds(headers = {}) {
  const value = Object.entries(headers).find(
    ([name]) => name.toLowerCase() === 'retry-after'
  )?.[1];
  const seconds = Number(value);
  if (Number.isFinite(seconds) && seconds >= 0) return seconds * 1000;
  const timestamp = Date.parse(value);
  return Number.isFinite(timestamp) ? Math.max(0, timestamp - Date.now()) : 0;
}

function waitForThrottleBackoff(headers, intervalMs = MINIMUM_BACKOFF_MS) {
  const intervals = Object.entries(headers || {})
    .filter(([name]) =>
      /^x-rate-limit-api-(key|token)-interval-ms$/i.test(name)
    )
    .map(([, value]) => Number(value))
    .filter(Number.isFinite);
  const delay = Math.max(
    MINIMUM_BACKOFF_MS,
    intervalMs,
    ...intervals,
    retryAfterMilliseconds(headers)
  );
  return new Promise((resolve) => setTimeout(resolve, delay));
}

module.exports = { waitForThrottleBackoff };
