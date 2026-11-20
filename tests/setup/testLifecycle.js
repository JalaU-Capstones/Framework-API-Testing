const { testContext } = require('../../src/context/testContext');

// Unit tests: fresh context before and after every case.
beforeEach(() => {
  testContext.reset();
  testContext.begin({ datasetId: 'unit' });
});

afterEach(() => {
  testContext.reset();
});
