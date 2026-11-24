// Resource-specific business rules, grouped by module. Each rule receives the
// case result { payload, variables, response, related } plus an optional
// argument (from "rule:argument") and returns null or a violation message.
function expectEqual(label, actual, expected) {
  return actual === expected
    ? null
    : `${label}: expected ${JSON.stringify(expected)}, received ${JSON.stringify(actual)}`;
}

function countRule(label, items, argument) {
  if (!Array.isArray(items)) {
    return `${label}: related data was not collected`;
  }
  return expectEqual(label, items.length, Number(argument));
}

const sortedJson = (values) => JSON.stringify([...(values || [])].sort());

// Trello marks a check item "complete" only when checked=true is sent.
const expectedState = (checked) =>
  checked === true || checked === 'true' ? 'complete' : 'incomplete';

const BOARD_RULES = {
  boardInWorkspace: ({ response, variables }) =>
    expectEqual(
      'idOrganization',
      response.data?.idOrganization,
      variables.workspaceId
    ),
  boardPermissionMatchesPayload: ({ payload, response }) =>
    expectEqual(
      'prefs.permissionLevel',
      response.data?.prefs?.permissionLevel,
      payload.prefs_permissionLevel
    ),
  boardListCount: ({ related }, count) =>
    countRule('lists on board', related?.boardLists, count),
  boardLabelCount: ({ related }, count) =>
    countRule('labels on board', related?.boardLabels, count),
};

const CARD_RULES = {
  cardInPreconditionList: ({ response, variables }) =>
    expectEqual('idList', response.data?.idList, variables.listId) ||
    expectEqual('idBoard', response.data?.idBoard, variables.boardId),
  cardLabelsMatchPayload: ({ payload, response }) =>
    expectEqual(
      'idLabels',
      sortedJson(response.data?.idLabels),
      sortedJson(payload.idLabels)
    ),
  cardDueMatchesPayload: ({ payload, response }) =>
    expectEqual(
      'due',
      response.data?.due && new Date(response.data.due).toISOString(),
      new Date(payload.due).toISOString()
    ),
  listCardCount: ({ related }, count) =>
    countRule('cards in precondition list', related?.listCards, count),
};

const LABEL_RULES = {
  labelOnPreconditionBoard: ({ response, variables }) =>
    expectEqual('idBoard', response.data?.idBoard, variables.boardId),
  labelColorMatchesPayload: ({ payload, response }) =>
    expectEqual('color', response.data?.color, payload.color),
  // Precondition boards come with Trello's default labels, so label rules
  // compare against the count captured before the request.
  boardLabelCountDelta: ({ related, variables }, delta) =>
    Array.isArray(related?.boardLabels)
      ? expectEqual(
          'new labels on board',
          related.boardLabels.length - variables.baselineLabelCount,
          Number(delta)
        )
      : 'new labels on board: related data was not collected',
};

const CHECKLIST_RULES = {
  checklistOnPreconditionCard: ({ response, variables }) =>
    expectEqual('idCard', response.data?.idCard, variables.cardId) ||
    expectEqual('idBoard', response.data?.idBoard, variables.boardId),
  checklistHasNoItems: ({ response }) =>
    countRule('checkItems in response', response.data?.checkItems, 0),
  cardChecklistCount: ({ related }, count) =>
    countRule(
      'checklists on precondition card',
      related?.cardChecklists,
      count
    ),
  checkItemInPreconditionChecklist: ({ response, variables }) =>
    expectEqual(
      'idChecklist',
      response.data?.idChecklist,
      variables.checklistId
    ),
  checkItemStateMatchesChecked: ({ payload, response }) =>
    expectEqual('state', response.data?.state, expectedState(payload.checked)),
  checklistItemCount: ({ related }, count) =>
    countRule(
      'items in precondition checklist',
      related?.checklistItems,
      count
    ),
};

const RESOURCE_RULES = Object.freeze({
  ...BOARD_RULES,
  ...CARD_RULES,
  ...LABEL_RULES,
  ...CHECKLIST_RULES,
});

module.exports = { RESOURCE_RULES, countRule, expectEqual };
