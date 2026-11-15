const trelloClient = require('../api/trelloClient');
const { buildBoardPayload } = require('../utils/testDataFactory');
const configuration = require('../config/configuration');
const {
  cleanupResources,
  executeHook,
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
      .then(({ data }) => data);
  });
}

function deleteTestBoard(boardId) {
  return executeHook('deleteTestBoard', () => {
    validateIdentifier(boardId, 'boardId');
    return trelloClient
      .delete(`/boards/${encodeURIComponent(boardId)}`)
      .then(({ data }) => data);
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
