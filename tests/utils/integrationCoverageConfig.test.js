describe('[type:unit][area:utils][importance:high][suite:regression] Integration coverage configuration', () => {
  const original = process.env.JEST_INTEGRATION_COVERAGE;

  afterEach(() => {
    if (original === undefined) {
      delete process.env.JEST_INTEGRATION_COVERAGE;
    } else {
      process.env.JEST_INTEGRATION_COVERAGE = original;
    }
    jest.resetModules();
  });

  it('keeps live coverage disabled by default', () => {
    delete process.env.JEST_INTEGRATION_COVERAGE;
    jest.resetModules();
    expect(require('../../jest.integration.config').collectCoverage).toBe(
      false
    );
  });

  it('writes a distinct JSON report only when explicitly requested', () => {
    process.env.JEST_INTEGRATION_COVERAGE = '1';
    jest.resetModules();
    const config = require('../../jest.integration.config');
    expect(config.collectCoverage).toBe(true);
    expect(config.coverageDirectory).toBe('coverage/integration');
    expect(config.coverageReporters).toContain('json');
  });

  it('limits integration coverage to API implementation code', () => {
    const config = require('../../jest.integration.config');
    expect(config.collectCoverageFrom).toEqual([
      'src/api/**/*.js',
      'src/cards/**/*.js',
      'src/config/**/*.js',
      'src/context/**/*.js',
      'src/hooks/**/*.js',
    ]);
    expect(config.coveragePathIgnorePatterns).toContain('/scripts/');
  });
});
