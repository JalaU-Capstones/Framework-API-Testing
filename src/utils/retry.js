const RETRYABLE_CODES = new Set([
  'ECONNABORTED',
  'ECONNRESET',
  'EAI_AGAIN',
  'ENETUNREACH',
  'ETIMEDOUT',
]);
const RETRYABLE_STATUSES = new Set([408, 500, 502, 503, 504]);

function isTransientError(error) {
  const responseText =
    typeof error?.response?.data === 'string'
      ? error.response.data
      : JSON.stringify(error?.response?.data || '');
  const limitExceeded = /API_(KEY|TOKEN)_LIMIT_EXCEEDED/i.test(responseText);
  if (error?.response?.status === 429 || limitExceeded) return false;
  return (
    RETRYABLE_CODES.has(error?.code) ||
    /socket hang up/i.test(error?.message || '') ||
    RETRYABLE_STATUSES.has(error?.response?.status)
  );
}

function wait(milliseconds) {
  return new Promise((resolve) => setTimeout(resolve, milliseconds));
}

async function retryTransientRequest(
  operation,
  { attempts = 3, initialDelayMs = 100 } = {}
) {
  for (let attempt = 1; ; attempt += 1) {
    try {
      return await operation();
    } catch (error) {
      if (attempt >= attempts || !isTransientError(error)) {
        throw error;
      }
      await wait(initialDelayMs * 2 ** (attempt - 1));
    }
  }
}

module.exports = { isTransientError, retryTransientRequest };
