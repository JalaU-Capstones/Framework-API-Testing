jest.mock('../../src/config/configuration', () => ({
  trelloWorkspaceId: 'workspace-a',
  trelloApiKey: 'key',
  trelloToken: 'token',
}));
const mockFiles = new Map();
jest.mock('node:fs', () => ({
  mkdirSync: jest.fn(),
  rmSync: jest.fn(),
  readFileSync: jest.fn((file) => {
    if (!mockFiles.has(file)) throw { code: 'ENOENT' };
    return mockFiles.get(file);
  }),
  writeFileSync: jest.fn((file, value) => mockFiles.set(file, value)),
}));
const fs = require('node:fs');
const config = require('../../src/config/configuration');
const scheduler = require('../../src/utils/outboundScheduler');
const { schedule } = scheduler;
const savedEnv = ['TEST_REQUEST_MODULE', 'TEST_STEP_DELAY_MS'].map((key) => [
  key,
  process.env[key],
]);
beforeEach(() => {
  jest.useFakeTimers();
  jest.clearAllMocks();
  mockFiles.clear();
  config.trelloWorkspaceId = 'board-performance-slug';
  config.trelloToken = 'token-a';
  process.env.TEST_REQUEST_MODULE = 'board';
  process.env.TEST_STEP_DELAY_MS = '1';
});
afterEach(() => {
  jest.useRealTimers();
  for (const [key, value] of savedEnv) {
    if (value === undefined) delete process.env[key];
    else process.env[key] = value;
  }
});
test('board runs share a rolling 12-call window across setup and canonical workspace IDs', async () => {
  expect(scheduler.BUDGETS).toMatchObject({ board: 12, combined: 38 });
  for (let call = 0; call < 12; call += 1) {
    const pending = schedule({ url: '/organizations/board-performance-slug' });
    await jest.advanceTimersByTimeAsync(1);
    await pending;
  }
  const stateFile = fs.writeFileSync.mock.calls.at(-2)[0];
  expect(JSON.parse(mockFiles.get(stateFile)).board).toHaveLength(12);
  expect(JSON.parse(mockFiles.get(stateFile)).combined).toHaveLength(12);
  config.trelloWorkspaceId = 'verified-workspace-id';
  config.trelloToken = 'token-b';
  const next = schedule({ url: '/organizations/board-performance-slug' });
  let settled = false;
  next.then(() => (settled = true));
  await jest.advanceTimersByTimeAsync(10008);
  expect(settled).toBe(false);
  await jest.advanceTimersByTimeAsync(2);
  await next;
  expect(fs.writeFileSync.mock.calls.at(-2)[0]).toBe(stateFile);
});

test('unclassified preflight calls consume every module allocation once', async () => {
  delete process.env.TEST_REQUEST_MODULE;
  const pending = schedule({ url: '/organizations/sqe3grupo2' });
  await jest.advanceTimersByTimeAsync(1);
  await pending;
  const stateFile = fs.writeFileSync.mock.calls.at(-2)[0];
  const ledger = JSON.parse(mockFiles.get(stateFile));
  for (const name of Object.keys(scheduler.BUDGETS)) {
    expect(ledger[name]).toHaveLength(1);
  }
});
