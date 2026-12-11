const { randomUUID } = require('node:crypto');
const {
  cleanupOwnedBoards,
  cleanupLabels,
  createTestBoard,
  createTestLabel,
} = require('../../../src/hooks');
const { createLabelTestContext } = require('./labelTestContext');

function createLabelsSuiteSetup(boardLabel) {
  const runId = randomUUID();
  const labelContext = createLabelTestContext({
    cleanupOwnedBoards,
    cleanupLabels,
    createTestBoard,
    createTestLabel,
  });

  return {
    labelContext,
    runId,
    async setup() {
      const mockMode =
        process.env.PERFORMANCE_API_MODE === 'mock' ||
        Boolean(process.env.MOCK_URL?.trim());
      if (mockMode) return;
      try {
        await labelContext.createBoard({
          name: `SQE3 TEST-${boardLabel} ${runId}`,
          description: 'Temporary Labels integration test board',
        });
      } catch {
        process.stderr.write(
          '[labels setup] Temporary board creation failed; board-dependent tests will fail fast.\n'
        );
      }
    },
    cleanup: () => labelContext.cleanup(),
  };
}

module.exports = { createLabelsSuiteSetup };
