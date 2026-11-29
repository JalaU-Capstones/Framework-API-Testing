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
function pendingResources() {
  return CLEANUP_STEPS.flatMap(([type]) =>
    testContext.getResources(type).map((id) => `${type}:${id}`)
  );
}

// Postcondition: delete everything the case created, then reset the context.
// Only owned resources are deleted. Every step runs even when an earlier one
// fails; failures are aggregated and always rejected, naming the IDs left.
function cleanupTrackedResources() {
  return executeHook('cleanupTrackedResources', async () => {
    const failures = [];

    for (const [type, deleteResource, name] of CLEANUP_STEPS) {
      try {
        await cleanupOwnedResources(
          type,
          testContext.getResources(type),
          deleteResource,
          name
        );
      } catch (error) {
        failures.push(error);
      }
    }

    const notDeleted = pendingResources();
    testContext.reset();

    if (failures.length > 0) {
      throw new AggregateError(
        failures,
        `Tracked resource cleanup failed; not deleted: ${notDeleted.join(', ') || 'none'}`
      );
    }
  });
}

module.exports = { beginTestCase, cleanupTrackedResources };
