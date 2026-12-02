const trelloClient = require('../api/trelloClient');
const { buildBoardPayload } = require('../utils/testDataFactory');
const configuration = require('../config/configuration');
const { testContext } = require('../context/testContext');
const {
  cleanupOwnedResources,
  cleanupResources,
  deleteTrackedResource,
  executeHook,
  trackCreated,
  validateIdentifier,
  validateName,
} = require('./hookUtils');

function createTestBoard({
  name,
  description = '',
  defaultLists = false,
} = {}) {
  return executeHook('createTestBoard', () => {
    validateName(name);
    validateIdentifier(configuration.trelloWorkspaceId, 'TRELLO_WORKSPACE_ID');
    const markedName = testContext.markName(name);
    const payload = {
      ...buildBoardPayload({ name: markedName, description, defaultLists }),
      idOrganization: configuration.trelloWorkspaceId,
    };
    return trelloClient
      .post('/boards', null, { params: payload })
      .then(async ({ data }) => {
        if (!data || data.idOrganization !== configuration.trelloWorkspaceId) {
          const error = new Error(
            'Created board does not belong to TRELLO_WORKSPACE_ID'
          );

          if (typeof data?.id === 'string') {
            // This POST created it, so register it: it is deleted as owned
            // and, if the delete fails, it stays registered and reported.
            trackCreated('boards', data, markedName);
            try {
              await deleteTestBoard(data.id);
            } catch (cleanupError) {
              throw new AggregateError(
                [error, cleanupError],
                'Created board workspace validation and cleanup failed'
              );
            }
          }

          throw error;
        }

        return trackCreated('boards', data, markedName);
      });
  });
}

// Low level: deletes by ID without an ownership check. Test code must use
// cleanupOwnedBoards or cleanupTrackedResources instead.
function deleteTestBoard(boardId) {
  return executeHook('deleteTestBoard', () => {
    validateIdentifier(boardId, 'boardId');
    return deleteTrackedResource(
      'boards',
      boardId,
      `/boards/${encodeURIComponent(boardId)}`
    ).then((data) => {
      testContext.untrackChildren('lists', boardId);
      return data;
    });
  });
}

function cleanupBoards(boardIds) {
  return executeHook('cleanupBoards', () =>
    cleanupResources(boardIds, deleteTestBoard, 'Board')
  );
}

function cleanupOwnedBoards(boardIds) {
  return executeHook('cleanupOwnedBoards', () =>
    cleanupOwnedResources('boards', boardIds, deleteTestBoard, 'Board')
  );
}

module.exports = {
  cleanupBoards,
  cleanupOwnedBoards,
  createTestBoard,
  deleteTestBoard,
};
