const fs = require('node:fs');
const vm = require('node:vm');
const source = fs.readFileSync(
  require.resolve('../integration/boards/boards.integration.test'),
  'utf8'
);

test.each([
  { name: 'mock profile', env: { PERFORMANCE_API_MODE: 'mock' }, live: false },
  { name: 'mock URL', env: { MOCK_URL: 'http://127.0.0.1:1' }, live: false },
  { name: 'live selection', env: {}, live: true },
])('$name registers only eligible board suites', ({ env, live }) => {
  const modules = [];
  const performance = jest.fn();
  const datasets = jest.fn();
  vm.runInNewContext(source, {
    jest: { setTimeout: jest.fn() },
    process: { env },
    require: (id) => {
      modules.push(id);
      return {
        describeBoardHttpPerformance: performance,
        describeDatasets: datasets,
      };
    },
  });
  expect(modules.includes('./boardCrud.integration')).toBe(live);
  expect(modules.includes('./boardAuditMembers')).toBe(live);
  expect(modules.includes('./boardAuditPreferences')).toBe(live);
  expect(modules.includes('./boardAuditBoundaries')).toBe(live);
  expect(datasets).toHaveBeenCalledTimes(live ? 1 : 0);
  expect(performance).toHaveBeenCalledTimes(1);
});
