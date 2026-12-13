const { trackCreated } = require('../../../src/hooks/hookUtils');

function createLabelTestContext({
  cleanupOwnedBoards,
  cleanupLabels,
  createTestBoard,
  createTestLabel,
  deleteTestLabel,
}) {
  const trackedLabelIds = new Set();
  let board;
  let boardCreationFailed = false;

  return {
    get board() {
      return board;
    },

    async createBoard(details) {
      try {
        board = await createTestBoard(details);
        if (typeof board?.id !== 'string' || board.id.length === 0) {
          throw new Error(
            'Temporary board response did not contain a string ID'
          );
        }
        return board;
      } catch (error) {
        board = undefined;
        boardCreationFailed = true;
        throw error;
      }
    },

    requireBoard() {
      if (!board) {
        const cause = boardCreationFailed
          ? 'The temporary test board could not be created.'
          : 'The temporary test board is not available.';
        throw new Error(
          `Labels integration prerequisite failed: ${cause} Check TRELLO_WORKSPACE_ID and the configured Trello credentials.`
        );
      }
      return board;
    },

    async createTrackedLabel(name, color = 'blue') {
      const targetBoard = this.requireBoard();
      const label = await createTestLabel({
        name,
        boardId: targetBoard.id,
        color,
      });
      if (typeof label?.id !== 'string' || label.id.length === 0) {
        throw new Error(
          'Labels integration prerequisite failed: created label response did not contain a string ID.'
        );
      }
      trackedLabelIds.add(label.id);
      return label;
    },

    trackUnexpectedLabel(response) {
      if (response.data?.id) {
        trackCreated(
          'labels',
          response.data,
          response.data.name,
          response.data.idBoard || board?.id
        );
        trackedLabelIds.add(response.data.id);
      }
    },

    forgetLabel(labelId) {
      trackedLabelIds.delete(labelId);
    },

    async deleteTrackedLabel(labelId) {
      const result = await deleteTestLabel(labelId);
      trackedLabelIds.delete(labelId);
      return result;
    },

    async cleanup() {
      const failures = [];

      if (trackedLabelIds.size > 0) {
        try {
          await cleanupLabels([...trackedLabelIds]);
        } catch (error) {
          failures.push(error);
        }
      }

      if (board) {
        try {
          await cleanupOwnedBoards([board.id]);
        } catch (error) {
          failures.push(error);
        }
      }

      if (failures.length > 0) {
        const details = failures
          .map((error) => error?.message || String(error))
          .join('; ');
        throw new AggregateError(
          failures,
          `Labels integration cleanup failed: ${details}`
        );
      }
    },
  };
}

module.exports = { createLabelTestContext };
