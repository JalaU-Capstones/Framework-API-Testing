function createLabelTestContext({
  cleanupOwnedBoards,
  cleanupLabels,
  createTestBoard,
  createTestLabel,
  deleteTestLabel,
}) {
  const trackedLabelIds = new Set();
  let board;

  return {
    get board() {
      return board;
    },

    async createBoard(details) {
      board = await createTestBoard(details);
      return board;
    },

    async createTrackedLabel(name, color = 'blue') {
      const label = await createTestLabel({
        name,
        boardId: board.id,
        color,
      });
      trackedLabelIds.add(label.id);
      return label;
    },

    trackUnexpectedLabel(response) {
      if (response.data?.id) {
        trackedLabelIds.add(response.data.id);
      }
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
