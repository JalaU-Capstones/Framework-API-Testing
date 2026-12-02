const trelloClient = require('../api/trelloClient');
const { testContext } = require('../context/testContext');
const {
  executeHook,
  trackCreated,
  validateIdentifier,
  validateName,
} = require('./hookUtils');

function createTestList({ boardId, name } = {}) {
  return executeHook('createTestList', () => {
    validateIdentifier(boardId, 'boardId');
    validateName(name);
    const markedName = testContext.markName(name);
    return trelloClient
      .post(`/boards/${encodeURIComponent(boardId)}/lists`, null, {
        params: { name: markedName },
      })
      .then(({ data }) => trackCreated('lists', data, markedName, boardId));
  });
}

function getBoardLists(boardId) {
  return executeHook('getBoardLists', () => {
    validateIdentifier(boardId, 'boardId');
    return trelloClient
      .get(`/boards/${encodeURIComponent(boardId)}/lists`)
      .then(({ data }) => data);
  });
}

module.exports = {
  createTestList,
  getBoardLists,
};
