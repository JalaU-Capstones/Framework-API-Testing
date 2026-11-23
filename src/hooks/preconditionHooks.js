const { testContext } = require('../context/testContext');
const { createTestBoard } = require('./boardHooks');
const { createTestCard } = require('./cardHooks');
const { createTestChecklist } = require('./checklistHooks');
const { createTestList } = require('./listHooks');
const { cleanupTrackedResources } = require('./lifecycleHooks');

// Runs a setup; if it fails, removes whatever it already created.
async function withCleanupOnFailure(setup) {
  try {
    return await setup();
  } catch (error) {
    try {
      await cleanupTrackedResources();
    } catch (cleanupError) {
      throw new AggregateError(
        [error, cleanupError],
        'Precondition setup and cleanup failed'
      );
    }
    throw error;
  }
}

function setupBoardWithList({ name, listName } = {}) {
  return withCleanupOnFailure(async () => {
    const board = await createTestBoard({
      name: name || testContext.uniqueName('SQE3 TEST-Board QA'),
    });
    const list = await createTestList({
      boardId: board.id,
      name: listName || 'Lista QA',
    });
    return { board, list };
  });
}

function setupCard({ name, boardName, listName } = {}) {
  return withCleanupOnFailure(async () => {
    const { board, list } = await setupBoardWithList({
      name: boardName,
      listName,
    });
    const card = await createTestCard({
      name: name || 'Card QA',
      listId: list.id,
    });
    return { board, list, card };
  });
}

function setupChecklist({ name = 'QA test checklist Hook' } = {}) {
  return withCleanupOnFailure(async () => {
    const { board, list, card } = await setupCard();
    const checklist = await createTestChecklist({ name, cardId: card.id });
    return { board, list, card, checklist };
  });
}

module.exports = { setupBoardWithList, setupCard, setupChecklist };
