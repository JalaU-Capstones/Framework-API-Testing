const trelloClient = require('../api/trelloClient');
const { buildBoardPayload } = require('../utils/testDataFactory');
const configuration = require('../config/configuration');
const {
  cleanupResources,
  executeHook,
  releaseDeleted,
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
    const payload = {
      ...buildBoardPayload({ name, description, defaultLists }),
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

        return trackCreated('boards', data);
      });
  });
}

function deleteTestBoard(boardId) {
  return executeHook('deleteTestBoard', () => {
    validateIdentifier(boardId, 'boardId');
    return trelloClient
      .delete(`/boards/${encodeURIComponent(boardId)}`)
      .then(({ data }) => releaseDeleted('boards', boardId, data));
  });
}

function cleanupBoards(boardIds) {
  return executeHook('cleanupBoards', () =>
    cleanupResources(boardIds, deleteTestBoard, 'Board')
  );
}

module.exports = {
  cleanupBoards,
  createTestBoard,
  deleteTestBoard,
};
