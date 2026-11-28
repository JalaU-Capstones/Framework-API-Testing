const {
  buildTestNamePattern,
  parseArguments,
} = require('../../scripts/runTaggedTests');
const { getTestArguments } = require('../../scripts/runIntegration');

describe('[type:unit][area:utils][importance:medium][suite:regression] Tagged test filters', () => {
  test('Should combine requested tags and exclusions in the name pattern', () => {
    const filters = parseArguments([
      '--type',
      'unit',
      '--area',
      'boards',
      '--suite',
      'regression',
      '--exclude-suite',
      'smoke',
    ]);

    expect(buildTestNamePattern(filters)).toBe(
      '(?=.*\\[type:(?:unit)\\])(?=.*\\[area:(?:boards)\\])(?=.*\\[suite:(?:regression)\\])(?!.*\\[suite:smoke\\])'
    );
  });

  test('Should accept multiple values for one dimension as alternatives', () => {
    const filters = parseArguments(['--area', 'boards,cards']);

    expect(buildTestNamePattern(filters)).toContain(
      '(?=.*\\[area:(?:boards|cards)\\])'
    );
  });

  test('Should reject unknown taxonomy values', () => {
    expect(() => parseArguments(['--importance', 'urgent'])).toThrow(
      'Invalid importance tag "urgent"'
    );
  });

  test('Should require one test type per filtered run', () => {
    expect(() =>
      parseArguments(['--type', 'unit', '--type', 'integration'])
    ).toThrow('Choose one test type per filtered run');
  });

  test('Should permit only a Jest test-name filter in safe integration runs', () => {
    expect(getTestArguments(['--testNamePattern', 'boards'])).toEqual([
      '--testNamePattern',
      'boards',
    ]);
    expect(getTestArguments(['--config', 'other.config.js'])).toBeNull();
  });
});
