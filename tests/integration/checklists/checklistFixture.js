const { setupCard, setupChecklist } = require('../../../src/hooks');

const HOOK_NAME = 'QA test checklist Hook';

// Precondition: board > list > card (> checklist). Teardown is handled by
// cleanupOwnedBoards in each suite and by the global lifecycle safety net.
async function createChecklistFixture({ withChecklist = true } = {}) {
  if (withChecklist) {
    return setupChecklist({ name: HOOK_NAME });
  }

  const { board, card } = await setupCard();
  return { board, card, checklist: null };
}

module.exports = { HOOK_NAME, createChecklistFixture };
