const trelloClient = require('../api/trelloClient');
const { buildCardPayload } = require('../utils/testDataFactory');
const {
  cleanupResources,
  executeHook,
  releaseDeleted,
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

    const payload = buildCardPayload({
      name,
      idList: listId,
      description,
      idLabels,
    });
    return trelloClient
      .post('/cards', null, { params: payload })
      .then(({ data }) => trackCreated('cards', data));
  });
}

function deleteTestCard(cardId) {
  return executeHook('deleteTestCard', () => {
    validateIdentifier(cardId, 'cardId');
    return trelloClient
      .delete(`/cards/${encodeURIComponent(cardId)}`)
      .then(({ data }) => releaseDeleted('cards', cardId, data));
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
