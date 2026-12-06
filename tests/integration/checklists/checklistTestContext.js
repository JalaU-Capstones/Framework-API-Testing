// Suite state for the Checklists integration tests. One temporary board,
// list and card are shared by every case; each case adds its own checklist
// on that card unless it only reads the shared read-only checklist.
function createChecklistTestContext({
  cleanupOwnedBoards,
  createTestBoard,
  createTestCard,
  createTestChecklist,
  createTestList,
}) {
  let board;
  let card;
  let readChecklist;
  let setupError;

  function requireId(resource, label) {
    if (typeof resource?.id !== 'string' || resource.id.length === 0) {
      throw new Error(`${label} response did not contain a string ID`);
    }
    return resource;
  }

  function prerequisiteError(what) {
    const cause = setupError
      ? `setup failed (${setupError.message})`
      : 'it is not available';
    return new Error(
      `Checklists integration prerequisite failed: the ${what} ${cause}. Check TRELLO_WORKSPACE_ID and the configured Trello credentials.`
    );
  }

  return {
    get board() {
      return board;
    },

    async createPreconditions({ boardName, readChecklistName }) {
      try {
        board = requireId(
          await createTestBoard({
            name: boardName,
            description: 'Temporary Checklists integration test board',
          }),
          'Temporary board'
        );
        const list = requireId(
          await createTestList({ boardId: board.id, name: 'Checklist cases' }),
          'Temporary list'
        );
        card = requireId(
          await createTestCard({
            name: 'Card holding test checklists',
            listId: list.id,
          }),
          'Temporary card'
        );
        readChecklist = requireId(
          await createTestChecklist({
            name: readChecklistName,
            cardId: card.id,
          }),
          'Read-only checklist'
        );
      } catch (error) {
        setupError = error;
        throw error;
      }
    },

    requireCard() {
      if (!card) {
        throw prerequisiteError('temporary card');
      }
      return card;
    },

    requireReadChecklist() {
      if (!readChecklist) {
        throw prerequisiteError('read-only checklist');
      }
      return readChecklist;
    },

    async createChecklist(name) {
      const targetCard = this.requireCard();
      const checklist = await createTestChecklist({
        name,
        cardId: targetCard.id,
      });
      return requireId(checklist, 'Created checklist');
    },

    // Deleting the board removes its list, card, checklists and check items,
    // so only the board created by this suite is ever deleted.
    async cleanup() {
      if (board) {
        await cleanupOwnedBoards([board.id]);
      }
    },
  };
}

module.exports = { createChecklistTestContext };
