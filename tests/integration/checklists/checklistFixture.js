const {
  cleanupBoards,
  createTestBoard,
  createTestCard,
  createTestChecklist,
  createTestList,
} = require('../../../src/hooks');

const HOOK_NAME = 'QA test checklist Hook';

async function createChecklistFixture({ withChecklist = true } = {}) {
  const board = await createTestBoard({ name: 'Board QA' });

  try {
    const list = await createTestList({ boardId: board.id, name: 'Lista QA' });
    const card = await createTestCard({ listId: list.id, name: 'Card QA' });
    const checklist = withChecklist
      ? await createTestChecklist({ name: HOOK_NAME, cardId: card.id })
      : null;
    return { board, card, checklist };
  } catch (error) {
    try {
      await cleanupBoards([board.id]);
    } catch (cleanupError) {
      throw new AggregateError(
        [error, cleanupError],
        'Checklist fixture setup and cleanup failed'
      );
    }

    throw error;
  }
}

module.exports = { HOOK_NAME, createChecklistFixture };
