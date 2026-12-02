const { cleanupTrackedResources } = require('../../src/hooks');
const { testContext } = require('../../src/context/testContext');
const { runDatasetCase } = require('../../src/utils/datasets/datasetCase');
const { loadAllDatasets } = require('../../src/utils/datasets/datasetLoader');
const {
  evaluateBusinessRules,
} = require('../../src/utils/datasets/businessRules');
const { validateSchema } = require('../../src/utils/datasets/responseSchemas');

// Same idea as the ClickUp example: one Jest test per dataset record.
// Each record creates its own precondition and afterEach deletes everything
// it created, even when the test fails (postcondition).
function describeDatasets(resources) {
  const area = resources[0];
  describe.each(loadAllDatasets({ resources }))(
    `[type:integration][area:${area}][importance:high][suite:regression] Dataset $metadata.dataset`,
    ({ records }) => {
      let preservedResources;
      beforeEach(() => {
        preservedResources = testContext.snapshot().resources;
      });
      afterEach(() =>
        cleanupTrackedResources({ preserveResources: preservedResources })
      );

      it.each(records)('$caseId - $description', async (record) => {
        const result = await runDatasetCase(record);
        const { status, data } = result.response;

        expect(record.expectedStatus).toContain(status);
        expect(validateSchema(data, record.expectedSchema)).toEqual([]);
        expect(evaluateBusinessRules(record.businessRules, result)).toEqual([]);
      });
    }
  );
}

module.exports = { describeDatasets };
