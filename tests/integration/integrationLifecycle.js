const { testContext } = require('../../src/context/testContext');
const { cleanupTrackedResources } = require('../../src/hooks');

// Integration suites build fixtures in beforeAll, so the "case" is the test
// file: fresh context before it, and a safety-net cleanup of anything still
// tracked after it (the suites' own afterAll hooks run first).
beforeAll(() => {
  testContext.begin({ datasetId: 'integration' });
});

afterAll(async () => {
  try {
    await cleanupTrackedResources();
  } finally {
    testContext.reset();
  }
});
