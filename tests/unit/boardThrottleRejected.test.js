jest.mock('../../src/config/configuration', () => ({
  trelloBaseUrl: 'https://trello.test/1',
  trelloApiKey: 'key',
  trelloToken: 'token',
  trelloWorkspaceId: 'workspace',
}));
jest.mock('../../src/utils/outboundScheduler', () => ({
  schedule: jest.fn().mockResolvedValue({}),
  recordRateLimitResponse: jest.fn(async () => {}),
  recordHeaders: jest.fn((headers) => headers),
}));

const client = require('../../src/api/trelloClient');
beforeEach(() => jest.useFakeTimers());
afterEach(() => jest.useRealTimers());

test('rejected live 429 propagates after Retry-After without retry', async () => {
  const error = new Error('429');
  const adapter = jest.fn(async (config) => {
    error.config = config;
    error.response = {
      config,
      status: 429,
      headers: { 'retry-after': '12' },
      data: 'limited',
    };
    throw error;
  });
  client.defaults.adapter = adapter;
  const pending = client.get('/boards').catch((caught) => caught);

  await jest.advanceTimersByTimeAsync(12000);
  await expect(pending).resolves.toBe(error);
  expect(adapter).toHaveBeenCalledTimes(1);
});
