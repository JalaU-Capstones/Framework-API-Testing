const trelloClient = require('../../api/trelloClient');
const configuration = require('../../config/configuration');
const { testContext } = require('../../context/testContext');
const { trackCreated } = require('../../hooks/hookUtils');
const {
  createTestChecklist,
  createTestLabel,
  setupBoardWithList,
  setupCard,
} = require('../../hooks');
const { resolvePayload } = require('./payloadTemplate');

// Negative records must get the HTTP status back instead of an exception.
// The payload goes in the JSON body: 16 KB card names do not fit in a URL.
const ACCEPT_ANY_STATUS = { validateStatus: () => true };
const post = (url, payload) =>
  trelloClient.post(url, payload, ACCEPT_ANY_STATUS);
const getData = async (url) => (await trelloClient.get(url)).data;
const created = (response) => response.status === 200 && response.data?.id;

// Precondition boards start with "SQE3 DDT-" and carry the run mark.
const boardName = (record) =>
  testContext.ownedName(`SQE3 DDT-${record.caseId}`);
// Boards are the only workspace-level resource, so their name must carry the
// run mark. Other types are scoped by their board and stay untouched: the
// boundary cases depend on exact lengths (e.g. a card name of 16384 chars).
function withOwnedName(resource, payload) {
  return resource === 'boards' && typeof payload.name === 'string'
    ? { ...payload, name: testContext.markName(payload.name) }
    : payload;
}
const workspaceId = () => configuration.trelloWorkspaceId;

async function prepareCard(record) {
  const { board, list, card } = await setupCard({
    boardName: boardName(record),
  });
  return {
    workspaceId: workspaceId(),
    boardId: board.id,
    listId: list.id,
    cardId: card.id,
  };
}

// For each module: precondition (prepare), the POST under test (execute) and
// the data the business rules check afterwards (inspect).
const OPERATIONS = {
  boards: {
    prepare: async () => ({ workspaceId: workspaceId() }),
    execute: (payload) => post('/boards', payload),
    inspect: async ({ response }) =>
      created(response)
        ? {
            boardLists: await getData(`/boards/${response.data.id}/lists`),
            boardLabels: await getData(`/boards/${response.data.id}/labels`),
          }
        : {},
  },
  cards: {
    async prepare(record) {
      const { board, list } = await setupBoardWithList({
        name: boardName(record),
      });
      const variables = {
        workspaceId: workspaceId(),
        boardId: board.id,
        listId: list.id,
      };
      if (record.preconditions.includes('label')) {
        const label = await createTestLabel({ name: 'DDT', boardId: board.id });
        variables.labelId = label.id;
      }
      return variables;
    },
    execute: (payload) => post('/cards', payload),
    inspect: async ({ variables }) => ({
      listCards: await getData(`/lists/${variables.listId}/cards`),
    }),
  },
  labels: {
    async prepare(record) {
      const { board } = await setupBoardWithList({ name: boardName(record) });
      const labels = await getData(`/boards/${board.id}/labels`);
      // Trello adds default labels to new boards: remember how many there were.
      return {
        workspaceId: workspaceId(),
        boardId: board.id,
        baselineLabelCount: labels.length,
      };
    },
    execute: (payload) => post('/labels', payload),
    inspect: async ({ variables }) => ({
      boardLabels: await getData(`/boards/${variables.boardId}/labels`),
    }),
  },
  checklists: {
    prepare: prepareCard,
    execute: (payload) => post('/checklists', payload),
    inspect: async ({ variables }) => ({
      cardChecklists: await getData(`/cards/${variables.cardId}/checklists`),
    }),
  },
  checkItems: {
    async prepare(record) {
      const variables = await prepareCard(record);
      const checklist = await createTestChecklist({
        name: 'DDT checklist',
        cardId: variables.cardId,
      });
      return { ...variables, checklistId: checklist.id };
    },
    execute: ({ idChecklist, ...payload }) =>
      post(`/checklists/${idChecklist}/checkItems`, payload),
    inspect: async ({ variables }) => ({
      checklistItems: await getData(
        `/checklists/${variables.checklistId}/checkItems`
      ),
    }),
  },
};

// Runs one dataset record in the active execution context, preserving any
// suite fixtures. It does not assert or clean up; the suite owns both steps.
async function runDatasetCase(record) {
  const operation = OPERATIONS[record.resource];
  const datasetId = `${record.dataset}/${record.caseId}`;
  if (testContext.runId === null) {
    testContext.begin({ datasetId });
  } else {
    testContext.setDatasetId(datasetId);
  }

  const variables = await operation.prepare(record);
  const payload = withOwnedName(
    record.resource,
    resolvePayload(record.payload, variables)
  );
  const response = await operation.execute(payload);
  // Track what the POST created so cleanupTrackedResources deletes it.
  if (created(response) && record.resource !== 'checkItems') {
    const name = record.resource === 'boards' ? payload.name : undefined;
    const parentId = {
      cards: variables.listId,
      labels: variables.boardId,
      checklists: variables.cardId,
    }[record.resource];
    trackCreated(record.resource, response.data, name, parentId);
  }
  const related = await operation.inspect({ variables, response });

  return {
    payload,
    variables,
    response: { status: response.status, data: response.data },
    related,
  };
}

module.exports = { runDatasetCase };
