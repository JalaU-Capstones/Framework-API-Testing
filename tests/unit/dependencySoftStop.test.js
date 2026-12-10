const {
  registerCase,
  failCase,
  resolveCase,
  resetDependencyStates,
} = require('../../src/utils/dependencySoftStop');

describe('[type:unit][area:soft-stop][importance:critical] Dependency soft stop', () => {
  beforeEach(resetDependencyStates);

  it('blocks dependent cases and preserves the failed prerequisite', () => {
    registerCase('setup');
    registerCase('dependent', { prerequisites: ['setup'] });
    registerCase('independent', { safe: true });
    failCase('setup', 'HTTP 500');

    expect(resolveCase('dependent')).toEqual(
      expect.objectContaining({
        status: 'blocked',
        diagnostic: expect.stringContaining('HTTP 500'),
      })
    );
    expect(resolveCase('independent')).toMatchObject({ status: 'ready' });
  });

  it('never reports a dependent case as passed', () => {
    registerCase('prerequisite');
    registerCase('child', { prerequisites: ['prerequisite'] });
    failCase('prerequisite', 'no board');
    expect(resolveCase('child').status).not.toBe('passed');
  });
});
