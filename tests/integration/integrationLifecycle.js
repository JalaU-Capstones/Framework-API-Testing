const { testContext } = require('../../src/context/testContext');
const { cleanupTrackedResources } = require('../../src/hooks');

const previousModule = process.env.TEST_REQUEST_MODULE;

// Integration suites share one context per file; their suite cleanup hooks can
// run after this setup-file safety net.
beforeAll(() => {
  if (
    /[\\/]boards[\\/](?:boards|boardCrud)\.integration\.test\.js$/.test(
      expect.getState().testPath || ''
    )
  ) {
    process.env.TEST_REQUEST_MODULE = 'board';
  }
  testContext.begin({ datasetId: 'integration' });
});

afterAll(async () => {
  try {
    await cleanupTrackedResources();
  } finally {
    if (previousModule === undefined) delete process.env.TEST_REQUEST_MODULE;
    else process.env.TEST_REQUEST_MODULE = previousModule;
  }
});
