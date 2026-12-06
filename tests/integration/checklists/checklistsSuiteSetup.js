const { randomUUID } = require('node:crypto');
const {
  cleanupOwnedBoards,
  createTestBoard,
  createTestCard,
  createTestChecklist,
  createTestList,
} = require('../../../src/hooks');
const { createChecklistTestContext } = require('./checklistTestContext');

// Documented initial ceiling from the Lab 6 issue: elapsed time of one HTTP
// request, measured without setup or teardown.
const LATENCY_CEILING_MS = 5000;

function createChecklistsSuiteSetup(boardLabel) {
  const runId = randomUUID();
  const readChecklistName = `Read-only checklist ${runId}`;
  const checklistContext = createChecklistTestContext({
    cleanupOwnedBoards,
    createTestBoard,
    createTestCard,
    createTestChecklist,
    createTestList,
  });

  return {
    checklistContext,
    readChecklistName,
    runId,
    async setup() {
      try {
        await checklistContext.createPreconditions({
          boardName: `SQE3 TEST-${boardLabel} ${runId}`,
          readChecklistName,
        });
      } catch (error) {
        process.stderr.write(
          `[checklists setup] ${error.message}; card-dependent tests will fail fast.\n`
        );
      }
    },
    cleanup: () => checklistContext.cleanup(),
  };
}

// Times only the request under test and prints it for the MR evidence.
async function timeRequest(label, sendRequest) {
  const startedAt = performance.now();
  const response = await sendRequest();
  const elapsedMs = performance.now() - startedAt;
  process.stdout.write(
    `[checklists latency] ${label} ${elapsedMs.toFixed(2)} ms\n`
  );
  return { response, elapsedMs };
}

module.exports = {
  LATENCY_CEILING_MS,
  createChecklistsSuiteSetup,
  timeRequest,
};
