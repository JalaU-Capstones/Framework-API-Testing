jest.mock('node:child_process', () => ({
  spawnSync: jest.fn(() => ({ status: 0 })),
}));
const { spawnSync } = require('node:child_process');
const { runModulePerformance } = require('../../scripts/runModulePerformance');

test('board profiles use the safe mock integration runner', () => {
  expect(
    runModulePerformance(['--module', 'boards', '--profile', 'spike'])
  ).toBe(0);
  const [command, args, options] = spawnSync.mock.calls[0];
  expect(command).toBe(process.execPath);
  expect(args[0]).toMatch(/runIntegration\.js$/);
  expect(options.env).toMatchObject({
    PERFORMANCE_API_MODE: 'mock',
    PERFORMANCE_PROFILE: 'spike',
    MOCK_URL: 'http://127.0.0.1:1',
  });
});

test('board integration profiles reject live load and isolate coverage', () => {
  const {
    parseArguments,
    runModuleIntegrationPerformance,
  } = require('../../scripts/runModuleIntegrationPerformance');
  expect(() => parseArguments(['--module', 'boards', '--live'])).toThrow(
    /mock-only/
  );
  spawnSync.mockClear();
  expect(runModuleIntegrationPerformance(['--module', 'boards'])).toBe(0);
  expect(spawnSync.mock.calls[0][2].env.JEST_INTEGRATION_COVERAGE).toBe('0');
});
