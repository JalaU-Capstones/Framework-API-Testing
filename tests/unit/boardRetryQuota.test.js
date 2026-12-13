const { retryTransientRequest } = require('../../src/utils/retry');

beforeEach(() => jest.useFakeTimers());
afterEach(() => jest.useRealTimers());

test.each([
  { name: 'HTTP 429', fields: { response: { status: 429 } } },
  {
    name: 'ECONNRESET with HTTP 429',
    fields: { code: 'ECONNRESET', response: { status: 429 } },
  },
  {
    name: 'API key quota marker',
    fields: { response: { status: 503, data: 'API_KEY_LIMIT_EXCEEDED' } },
  },
  {
    name: 'API token quota marker',
    fields: { response: { status: 503, data: 'API_TOKEN_LIMIT_EXCEEDED' } },
  },
])('does not retry throttling error: $name', async ({ fields }) => {
  const error = Object.assign(new Error('limited'), fields);
  const operation = jest.fn().mockRejectedValue(error);
  const outcome = retryTransientRequest(operation).catch((caught) => caught);

  await jest.advanceTimersByTimeAsync(1000);
  await expect(outcome).resolves.toBe(error);
  expect(operation).toHaveBeenCalledTimes(1);
});
