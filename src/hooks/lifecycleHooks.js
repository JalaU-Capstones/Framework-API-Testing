const { testContext } = require('../context/testContext');
const { cleanupResources, executeHook } = require('./hookUtils');
const { deleteTestBoard } = require('./boardHooks');
const { deleteTestCard } = require('./cardHooks');
const { deleteTestChecklist } = require('./checklistHooks');
const { deleteTestLabel } = require('./labelHooks');

// Children first; lists are removed together with their board.
const CLEANUP_STEPS = [
  ['checklists', deleteTestChecklist, 'Checklist'],
  ['cards', deleteTestCard, 'Card'],
  ['labels', deleteTestLabel, 'Label'],
  ['boards', deleteTestBoard, 'Board'],
];

// A resource already removed (by the test or by its parent) is not a failure.
function ignoreMissing(type, deleteResource) {
  return async (id) => {
    try {
      return await deleteResource(id);
    } catch (error) {
      if (error.response?.status === 404) {
        testContext.untrack(type, id);
        return null;
      }
      throw error;
    }
  };
}

function beginTestCase({ datasetId } = {}) {
  return testContext.begin({ datasetId });
}

// Postcondition: delete everything the case created, then reset the context.
// Every step runs even when an earlier one fails; failures are aggregated.
function cleanupTrackedResources() {
  return executeHook('cleanupTrackedResources', async () => {
    const failures = [];

    for (const [type, deleteResource, name] of CLEANUP_STEPS) {
      try {
        await cleanupResources(
          testContext.getResources(type),
          ignoreMissing(type, deleteResource),
          name
        );
      } catch (error) {
        failures.push(error);
      }
    }

    testContext.reset();

    if (failures.length > 0) {
      throw new AggregateError(failures, 'Tracked resource cleanup failed');
    }
  });
}

module.exports = { beginTestCase, cleanupTrackedResources };
