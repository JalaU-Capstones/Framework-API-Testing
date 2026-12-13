const fs = require('node:fs');
const vm = require('node:vm');

it.each([
  { name: 'live', env: {}, expected: 0 },
  { name: 'mock mode', env: { PERFORMANCE_API_MODE: 'mock' }, expected: 1 },
  { name: 'mock URL', env: { MOCK_URL: 'http://127.0.0.1:1' }, expected: 1 },
])('registers labels load hooks only for $name', ({ env, expected }) => {
  const beforeAll = jest.fn();
  const afterAll = jest.fn();
  const describe = jest.fn();
  const module = { exports: {} };
  vm.runInNewContext(
    fs.readFileSync(
      require.resolve('../integration/labels/labelsPerformanceSupport'),
      'utf8'
    ),
    {
      require: jest.fn(() => ({})),
      module,
      process: { env },
      beforeAll,
      afterAll,
      describe,
    }
  );
  module.exports.describeLabelsPerformance();
  expect(beforeAll).toHaveBeenCalledTimes(expected);
  expect(afterAll).toHaveBeenCalledTimes(expected);
  expect(describe).toHaveBeenCalledTimes(expected);
});
