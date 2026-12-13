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

test('fulfilled live 429 returns after backoff without retry', async () => {
  const adapter = jest.fn(async (config) => ({
    config,
    status: 429,
    statusText: '',
    headers: {},
    data: 'limited',
    request: {},
  }));
  client.defaults.adapter = adapter;
  const pending = client.get('/boards', { validateStatus: () => true });

  await jest.advanceTimersByTimeAsync(10000);
  await expect(pending).resolves.toMatchObject({ status: 429 });
  expect(adapter).toHaveBeenCalledTimes(1);
});
