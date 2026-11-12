const trelloClient = require('../api/trelloClient');
const { buildChecklistPayload } = require('../utils/testDataFactory');
const {
  cleanupResources,
  executeHook,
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
      .then(({ data }) => data);
  });
}

function deleteTestChecklist(checklistId) {
  return executeHook('deleteTestChecklist', () => {
    validateIdentifier(checklistId, 'checklistId');
    return trelloClient
      .delete(`/checklists/${encodeURIComponent(checklistId)}`)
      .then(({ data }) => data);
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
