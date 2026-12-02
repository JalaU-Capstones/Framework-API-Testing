const { testContext } = require('../../src/context/testContext');
const { cleanupTrackedResources } = require('../../src/hooks');

// Integration suites share one context per file; their suite cleanup hooks can
// run after this setup-file safety net.
beforeAll(() => {
  testContext.begin({ datasetId: 'integration' });
});

afterAll(() => cleanupTrackedResources());
