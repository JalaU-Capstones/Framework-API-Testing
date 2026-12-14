const softStop = require('../../../src/utils/dependencySoftStop');
const { testContext } = require('../../../src/context/testContext');

function createBoardAuditContext(caseId) {
  const setupCase = `${caseId}-setup`;
  const dependentCase = `${caseId}-dependent`;
  let board;
  let initialBoards = new Set();

  async function setup(createTestBoard, name) {
    initialBoards = new Set(testContext.getResources('boards'));
    softStop.registerCase(setupCase);
    softStop.registerCase(dependentCase, { prerequisites: [setupCase] });
    try {
      board = await createTestBoard({ name });
      if (!board?.id) throw new Error('Board setup did not return an ID');
      softStop.resolveCase(setupCase);
    } catch (error) {
      softStop.failCase(setupCase, error.message);
    }
  }

  function requireBoard(action) {
    const state = softStop.resolveCase(dependentCase);
    if (state.status !== 'ready') {
      throw new Error(`${action} blocked: ${state.diagnostic}`);
    }
    return board;
  }

  async function cleanup(cleanupOwnedBoards) {
    const created = testContext
      .getResources('boards')
      .filter((id) => !initialBoards.has(id));
    if (board?.id && !initialBoards.has(board.id)) created.push(board.id);
    await cleanupOwnedBoards([...new Set(created)]);
  }

  return { setup, requireBoard, cleanup };
}

module.exports = { createBoardAuditContext };
