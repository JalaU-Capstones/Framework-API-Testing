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
const { schedule } = require('../../src/utils/outboundScheduler');
beforeEach(() => jest.useFakeTimers());
afterEach(() => jest.useRealTimers());

test('live 429 blocks board writes but permits cleanup and verification', async () => {
  const adapter = jest.fn(async (config) => ({
    config,
    status: adapter.mock.calls.length === 1 ? 429 : 200,
  }));
  client.defaults.adapter = adapter;
  const limited = client.get('/boards/b1', { validateStatus: () => true });
  await jest.advanceTimersByTimeAsync(10000);
  await limited;
  expect(adapter).toHaveBeenCalledTimes(1);
  const writes = [
    client.post('/boards'),
    client.post('./boards'),
    client.put('/./boards/b1'),
    client.patch('https://trello.test/1/%62oards/b1'),
    client.put('https://trello.test/1/boards/b1'),
    client.patch('boards/b1'),
  ];
  await Promise.all(
    writes.map((request) =>
      expect(request).rejects.toMatchObject({ code: 'BOARD_MUTATIONS_STOPPED' })
    )
  );
  expect(adapter).toHaveBeenCalledTimes(1);
  await client.delete('/boards/b1');
  await client.get('https://trello.test/1/boards/b1');
  expect(adapter).toHaveBeenCalledTimes(3);
  expect(schedule).toHaveBeenCalledTimes(3);
});
