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
it('creates and deletes an owned fixture before exposing its missing ID', async () => {
  const remove = jest.fn().mockResolvedValue(null);
  jest.resetModules();
  jest.doMock('../../src/hooks/hookUtils', () => ({
    deleteTrackedResource: remove,
  }));
  const { deletedFixture } = require('../integration/deletedFixture');
  const create = jest.fn().mockResolvedValue({ id: 'created-card' });
  expect(await deletedFixture('cards', create)).toBe('created-card');
  expect(create).toHaveBeenCalledTimes(1);
  expect(remove).toHaveBeenCalledWith(
    'cards',
    'created-card',
    '/cards/created-card'
  );
});

it('never exposes a missing fixture ID when owned deletion fails', async () => {
  const remove = jest.fn().mockRejectedValue(new Error('cleanup failed'));
  jest.resetModules();
  jest.doMock('../../src/hooks/hookUtils', () => ({
    deleteTrackedResource: remove,
  }));
  const { deletedFixture } = require('../integration/deletedFixture');
  await expect(
    deletedFixture('labels', async () => ({ id: 'created-label' }))
  ).rejects.toThrow('cleanup failed');
});

it('does not register card load profiles against live boards', () => {
  const describe = jest.fn();
  const module = { exports: {} };
  vm.runInNewContext(
    fs.readFileSync(
      require.resolve('../integration/cards/cardsPerformanceSupport'),
      'utf8'
    ),
    { require: jest.fn(() => ({})), module, process: { env: {} }, describe }
  );
  module.exports.describeCardsPerformance();
  expect(describe).not.toHaveBeenCalled();
});
