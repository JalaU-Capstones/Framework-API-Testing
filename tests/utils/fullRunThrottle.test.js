const { useThrottleClient } = require('./fullRunThrottleSupport');
const state = useThrottleClient();

describe('[type:unit][area:api][importance:critical][suite:regression] Full-run throttle stop', () => {
  it.each(['resolved', 'rejected'])(
    'Should stop writes before scheduling after one %s live 429 attempt',
    async (outcome) => {
      const { client, adapter, scheduler } = state;
      const response = { status: 429, data: 'limit', headers: {} };
      if (outcome === 'resolved') adapter.mockResolvedValueOnce(response);
      else
        adapter.mockRejectedValueOnce(
          Object.assign(new Error('limit'), { response })
        );
      await client.get('/cards/owned').catch(() => {});
      expect(adapter).toHaveBeenCalledTimes(1);
      expect(scheduler).toHaveBeenCalledTimes(1);
      for (const method of ['post', 'put', 'patch']) {
        for (const resource of ['cards', 'checklists', 'labels', 'boards']) {
          await expect(
            client[method](`/${resource}/owned`)
          ).rejects.toMatchObject({
            code: 'LIVE_MUTATIONS_STOPPED',
          });
        }
      }
      expect(adapter).toHaveBeenCalledTimes(1);
      expect(scheduler).toHaveBeenCalledTimes(1);
      await client.get('/boards/owned');
      await client.delete('/boards/owned');
      expect(adapter).toHaveBeenCalledTimes(3);
    }
  );
});
