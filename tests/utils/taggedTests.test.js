const {
  buildTestNamePattern,
  parseArguments,
} = require('../../scripts/runTaggedTests');
const { getTestArguments } = require('../../scripts/runIntegration');
const {
  parseArguments: parseModuleArguments,
} = require('../../scripts/runModulePerformance');
const {
  parseArguments: parseModuleIntegrationArguments,
} = require('../../scripts/runModuleIntegrationPerformance');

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

  test('Should parse delay forwarding without mixing it into taxonomy tags', () => {
    const filters = parseArguments(['--area', 'labels', '--delay-ms', '1500']);
    expect(filters.include.area).toEqual(['labels']);
    expect(filters.delay.value).toBe(1500);
    expect(buildTestNamePattern(filters)).toContain(
      '(?=.*\\[area:(?:labels)\\])'
    );
  });

  test('Should reject invalid delay values', () => {
    expect(() => parseArguments(['--delay-ms', '-1'])).toThrow(
      '--delay-ms must be a non-negative integer'
    );
  });

  test('Should accept delay plus multiple area tags', () => {
    const filters = parseArguments([
      '--area',
      'boards,labels',
      '--delay-ms=200',
    ]);
    expect(filters.include.area).toEqual(['boards', 'labels']);
    expect(filters.delay.value).toBe(200);
  });

  test('Should parse generic module performance targets', () => {
    expect(
      parseModuleArguments(['--module', 'cards', '--profile', 'spike'])
    ).toEqual(
      expect.objectContaining({
        moduleName: 'cards',
        profile: 'spike',
      })
    );
  });

  test('Should reject unsupported module performance targets', () => {
    expect(() => parseModuleArguments(['--module', 'unknown'])).toThrow(
      'Unsupported module'
    );
  });

  test('Should parse generic integration module and live delay flags', () => {
    expect(
      parseModuleIntegrationArguments([
        '--module',
        'labels',
        '--live',
        '--delay-ms',
        '1500',
      ])
    ).toEqual({
      moduleName: 'labels',
      live: true,
      delay: '1500',
    });
  });
});
