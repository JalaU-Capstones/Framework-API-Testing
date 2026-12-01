const trelloClient = require('../../../src/api/trelloClient');
const configuration = require('../../../src/config/configuration');
const { cleanupOwnedBoards } = require('../../../src/hooks');
const { trackCreated } = require('../../../src/hooks/hookUtils');
const { buildBoardPayload } = require('../../../src/utils/testDataFactory');
const { testContext } = require('../../../src/context/testContext');

function createBoardInWorkspace(name) {
  const markedName = testContext.markName(name);
  return trelloClient
    .post('/boards', null, {
      params: {
        ...buildBoardPayload({ name: markedName }),
        idOrganization: configuration.trelloWorkspaceId,
      },
    })
    .then((response) => {
      trackCreated('boards', response.data, markedName);
      return response;
    });
}

async function runBoardLifecycle(name) {
  let boardId;
  let deleted = false;
  try {
    const created = await createBoardInWorkspace(name);
    boardId = created.data.id;
    const path = `/boards/${boardId}`;
    const retrieved = await trelloClient.get(path);
    const updated = await trelloClient.put(path, null, {
      params: { name: `${name} updated`, desc: 'E2E updated description' },
    });
    const persisted = await trelloClient.get(path);
    const removed = await trelloClient.delete(path);
    deleted = removed.status === 200;
    if (deleted) {
      testContext.untrack('boards', boardId);
    }
    const missing = await trelloClient.get(path, {
      validateStatus: () => true,
    });
    return { created, retrieved, updated, persisted, removed, missing };
  } finally {
    await cleanupOwnedBoards(deleted ? [] : [boardId]);
  }
}

module.exports = { createBoardInWorkspace, runBoardLifecycle };
