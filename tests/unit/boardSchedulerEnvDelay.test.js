jest.mock('../../src/config/configuration', () => ({
  trelloWorkspaceId: '',
  trelloApiKey: '',
  trelloToken: '',
}));
const { resolveDelay } = require('../../src/utils/outboundScheduler');
const originalArgv = process.argv;
const originalDelay = process.env.TEST_STEP_DELAY_MS;
beforeEach(() => {
  process.argv = ['node', 'jest'];
  delete process.env.TEST_STEP_DELAY_MS;
});
afterEach(() => {
  process.argv = originalArgv;
  if (originalDelay === undefined) delete process.env.TEST_STEP_DELAY_MS;
  else process.env.TEST_STEP_DELAY_MS = originalDelay;
});

test('accepts environment boundaries but preserves live-zero protection', () => {
  process.env.TEST_STEP_DELAY_MS = '60000';
  expect(resolveDelay({ live: true })).toBe(60000);
  process.env.TEST_STEP_DELAY_MS = '0';
  expect(resolveDelay()).toBe(0);
  expect(() => resolveDelay({ live: true })).toThrow(/reject 0 ms/);
});

test.each(['oops', '-1', '60001'])(
  'rejects environment delay outside 0..60000: %s',
  (value) => {
    process.env.TEST_STEP_DELAY_MS = value;
    expect(() => resolveDelay()).toThrow(/0 and 60000/);
  }
);
