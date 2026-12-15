jest.mock('../../src/config/configuration', () => ({
  trelloWorkspaceId: '',
  trelloApiKey: '',
  trelloToken: '',
}));
const { resolveDelay } = require('../../src/utils/outboundScheduler');
const originalArgv = process.argv;
afterEach(() => {
  process.argv = originalArgv;
});

test.each([
  [['--delay-ms=0'], 0],
  [['--delay-ms', '60000'], 60000],
])('accepts bounded CLI delay %p', (args, expected) => {
  process.argv = ['node', 'jest', ...args];
  expect(resolveDelay()).toBe(expected);
});

test('rejects malformed or out-of-range CLI delay', () => {
  for (const argument of [
    '--delay-ms=oops',
    '--delay-ms=60001',
    '--delay-ms=-1',
  ]) {
    process.argv = ['node', 'jest', ...argument.split(' ')];
    expect(() => resolveDelay()).toThrow(/0 and 60000/);
  }
});
