const { testContext } = require('../context/testContext');
const { cleanupOwnedResources, executeHook } = require('./hookUtils');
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

function beginTestCase({ datasetId } = {}) {
  return testContext.begin({ datasetId });
}

// Resources still registered after every step ran: deletions that failed or
// were refused because the run does not own them.
function resourcesToClean(type, preserveResources) {
  const preserved = new Set(preserveResources?.[type] || []);
  return testContext.getResources(type).filter((id) => !preserved.has(id));
}

function pendingResources(preserveResources) {
  return Object.entries(testContext.snapshot().resources).flatMap(
    ([type, resourceIds]) => {
      const preserved = new Set(preserveResources?.[type] || []);
      return resourceIds
        .filter((id) => !preserved.has(id))
        .map((id) => `${type}:${id}`);
    }
  );
}

function cleanupTrackedResources({ preserveResources } = {}) {
  return executeHook('cleanupTrackedResources', async () => {
    const failures = [];

    for (const [type, deleteResource, name] of CLEANUP_STEPS) {
      try {
        await cleanupOwnedResources(
          type,
          resourcesToClean(type, preserveResources),
          deleteResource,
          name
        );
      } catch (error) {
        failures.push(error);
      }
    }

    const notDeleted = pendingResources(preserveResources);

    if (failures.length > 0 || notDeleted.length > 0) {
      if (failures.length === 0) {
        failures.push(
          new Error(
            `Resources remain registered after cleanup: ${notDeleted.join(', ')}`
          )
        );
      }
      throw new AggregateError(
        failures,
        `Tracked resource cleanup failed; not deleted: ${notDeleted.join(', ') || 'none'}`
      );
    }

    if (!preserveResources) {
      testContext.reset();
    }
  });
}

module.exports = { beginTestCase, cleanupTrackedResources };
