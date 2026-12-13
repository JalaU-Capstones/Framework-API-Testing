jest.mock('../../src/config/configuration', () => ({
  trelloBaseUrl: 'https://trello.test/1',
  trelloApiKey: 'fake-key',
  trelloToken: 'fake-token',
  trelloWorkspaceId: 'sqe3grupo2',
}));
jest.mock('../../src/utils/outboundScheduler', () => ({
  schedule: jest.fn(async () => ({})),
  recordRateLimitResponse: jest.fn(async () => {}),
  recordHeaders: jest.fn(() => ({})),
}));
jest.mock('../../src/utils/boardThrottleBackoff', () => ({
  waitForThrottleBackoff: jest.fn(async () => {}),
}));

function useThrottleClient() {
  const state = {};
  const names = ['TEST_STOP_ALL_MUTATIONS_ON_429', 'TEST_RUN_LEDGER_FILE'];
  const originals = names.map((name) => process.env[name]);
  beforeEach(() => {
    jest.resetModules();
    process.env.TEST_STOP_ALL_MUTATIONS_ON_429 = '1';
    delete process.env.TEST_RUN_LEDGER_FILE;
    state.client = require('../../src/api/trelloClient');
    state.scheduler = require('../../src/utils/outboundScheduler').schedule;
    state.adapter = jest.fn(async (config) => ({
      status: 200,
      data: {},
      headers: {},
      config,
    }));
    state.client.defaults.adapter = state.adapter;
  });
  afterEach(() => {
    names.forEach((name, index) => {
      if (originals[index] === undefined) delete process.env[name];
      else process.env[name] = originals[index];
    });
  });
  return state;
}

module.exports = { useThrottleClient };
