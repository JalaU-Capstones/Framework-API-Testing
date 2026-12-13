const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { useThrottleClient } = require('./fullRunThrottleSupport');
const state = useThrottleClient();
const scratch = fs.mkdtempSync(path.join(os.tmpdir(), 'full-run-throttle-'));

it('[type:unit][area:api][importance:critical][suite:regression] Should share a throttle stop across isolated clients', async () => {
  process.env.TEST_RUN_LEDGER_FILE = path.join(scratch, 'run.jsonl');
  fs.writeFileSync(process.env.TEST_RUN_LEDGER_FILE, 'ownership ledger\n');
  const marker = `${process.env.TEST_RUN_LEDGER_FILE}.mutations-stopped`;
  state.adapter.mockResolvedValueOnce({
    status: 429,
    data: 'limit',
    headers: {},
  });
  await state.client.get('/cards/owned');
  expect(fs.readFileSync(marker, 'utf8')).toBe(
    'Live rate limit; writes stopped.\n'
  );
  expect(fs.statSync(marker).mode & 0o777).toBe(0o600);
  expect(fs.readFileSync(process.env.TEST_RUN_LEDGER_FILE, 'utf8')).toBe(
    'ownership ledger\n'
  );
  jest.resetModules();
  const isolated = require('../../src/api/trelloClient');
  const adapter = jest.fn(async (config) => ({
    status: 200,
    data: {},
    headers: {},
    config,
  }));
  isolated.defaults.adapter = adapter;
  const scheduler = require('../../src/utils/outboundScheduler').schedule;
  await expect(isolated.post('/cards')).rejects.toMatchObject({
    code: 'LIVE_MUTATIONS_STOPPED',
  });
  expect(adapter).not.toHaveBeenCalled();
  expect(scheduler).not.toHaveBeenCalled();
  await isolated.get('/boards/owned');
  await isolated.delete('/boards/owned');
  expect(adapter).toHaveBeenCalledTimes(2);
  delete process.env.TEST_STOP_ALL_MUTATIONS_ON_429;
  await isolated.post('/cards');
  expect(adapter).toHaveBeenCalledTimes(3);
});
