const trelloClient = require('../api/trelloClient');
const { buildLabelPayload } = require('../utils/testDataFactory');
const {
  cleanupResources,
  deleteTrackedResource,
  executeHook,
  trackCreated,
  validateIdentifier,
  validateName,
} = require('./hookUtils');

function createTestLabel({ name, boardId, color = 'green' } = {}) {
  return executeHook('createTestLabel', () => {
    validateName(name);
    validateIdentifier(boardId, 'boardId');
    const payload = buildLabelPayload({ name, idBoard: boardId, color });
    return trelloClient
      .post('/labels', null, { params: payload })
      .then(({ data }) => trackCreated('labels', data, name, boardId));
  });
}

function deleteTestLabel(labelId) {
  return executeHook('deleteTestLabel', () => {
    validateIdentifier(labelId, 'labelId');
    return deleteTrackedResource(
      'labels',
      labelId,
      `/labels/${encodeURIComponent(labelId)}`
    );
  });
}

function cleanupLabels(labelIds) {
  return executeHook('cleanupLabels', () =>
    cleanupResources(labelIds, deleteTestLabel, 'Label')
  );
}

module.exports = {
  cleanupLabels,
  createTestLabel,
  deleteTestLabel,
};
