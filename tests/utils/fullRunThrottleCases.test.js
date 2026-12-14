const { useThrottleClient } = require('./fullRunThrottleSupport');
const state = useThrottleClient();

describe('[type:unit][area:api][importance:critical][suite:regression] Full-run throttle compatibility', () => {
  it('Should retain default non-board writes after a live 429', async () => {
    const { client, adapter } = state;
    delete process.env.TEST_STOP_ALL_MUTATIONS_ON_429;
    adapter.mockResolvedValueOnce({ status: 429, data: 'limit', headers: {} });
    await client.get('/boards/owned');
    await client.post('/cards');
    await expect(client.post('/boards')).rejects.toMatchObject({
      code: 'BOARD_MUTATIONS_STOPPED',
    });
    expect(adapter).toHaveBeenCalledTimes(2);
  });

  it('Should stop writes when a live body reports a key limit', async () => {
    const { client, adapter } = state;
    adapter.mockResolvedValueOnce({
      status: 200,
      data: 'API_KEY_LIMIT_EXCEEDED',
      headers: {},
    });
    await client.get('/cards/owned');
    await expect(client.post('/cards')).rejects.toMatchObject({
      code: 'LIVE_MUTATIONS_STOPPED',
    });
    expect(adapter).toHaveBeenCalledTimes(1);
  });

  it('Should keep mock writes available without live credentials', async () => {
    const { client, adapter } = state;
    require('../../src/config/configuration').trelloToken = '';
    adapter.mockResolvedValueOnce({ status: 429, data: 'limit', headers: {} });
    await client.get('/cards/owned');
    await client.post('/cards');
    expect(adapter).toHaveBeenCalledTimes(2);
  });
});
