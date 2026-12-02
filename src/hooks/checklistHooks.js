const trelloClient = require('../api/trelloClient');
const { buildChecklistPayload } = require('../utils/testDataFactory');
const {
  cleanupResources,
  deleteTrackedResource,
  executeHook,
  trackCreated,
  validateIdentifier,
  validateName,
} = require('./hookUtils');

function createTestChecklist({ name, cardId } = {}) {
  return executeHook('createTestChecklist', () => {
    validateName(name);
    validateIdentifier(cardId, 'cardId');
    const payload = buildChecklistPayload({ name, idCard: cardId });
    return trelloClient
      .post('/checklists', null, { params: payload })
      .then(({ data }) => trackCreated('checklists', data, name, cardId));
  });
}

function deleteTestChecklist(checklistId) {
  return executeHook('deleteTestChecklist', () => {
    validateIdentifier(checklistId, 'checklistId');
    return deleteTrackedResource(
      'checklists',
      checklistId,
      `/checklists/${encodeURIComponent(checklistId)}`
    );
  });
}

function cleanupChecklists(checklistIds) {
  return executeHook('cleanupChecklists', () =>
    cleanupResources(checklistIds, deleteTestChecklist, 'Checklist')
  );
}

module.exports = {
  cleanupChecklists,
  createTestChecklist,
  deleteTestChecklist,
};
