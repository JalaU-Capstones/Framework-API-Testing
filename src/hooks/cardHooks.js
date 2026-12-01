const trelloClient = require('../api/trelloClient');
const { buildCardPayload } = require('../utils/testDataFactory');
const { testContext } = require('../context/testContext');
const {
  cleanupResources,
  deleteTrackedResource,
  executeHook,
  trackCreated,
  validateIdentifier,
  validateName,
} = require('./hookUtils');

function createTestCard({
  name,
  listId,
  description = '',
  idLabels = [],
} = {}) {
  return executeHook('createTestCard', () => {
    validateName(name);
    validateIdentifier(listId, 'listId');

    if (!Array.isArray(idLabels)) {
      throw new TypeError('idLabels must be an array');
    }

    const markedName = testContext.markName(name);
    const payload = buildCardPayload({
      name: markedName,
      idList: listId,
      description,
      idLabels,
    });
    return trelloClient
      .post('/cards', null, { params: payload })
      .then(({ data }) => trackCreated('cards', data, markedName, listId));
  });
}

function deleteTestCard(cardId) {
  return executeHook('deleteTestCard', () => {
    validateIdentifier(cardId, 'cardId');
    return deleteTrackedResource(
      'cards',
      cardId,
      `/cards/${encodeURIComponent(cardId)}`
    );
  });
}

function cleanupCards(cardIds) {
  return executeHook('cleanupCards', () =>
    cleanupResources(cardIds, deleteTestCard, 'Card')
  );
}

module.exports = {
  cleanupCards,
  createTestCard,
  deleteTestCard,
};
