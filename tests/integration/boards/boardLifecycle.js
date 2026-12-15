const trelloClient = require('../../../src/api/trelloClient');
const configuration = require('../../../src/config/configuration');
const { cleanupOwnedBoards } = require('../../../src/hooks');
const { trackCreated } = require('../../../src/hooks/hookUtils');
const { buildBoardPayload } = require('../../../src/utils/testDataFactory');
const { testContext } = require('../../../src/context/testContext');
const { expectRunOwnedBoard, expectSuccess } = require('./boardAssertions');

function createBoardInWorkspace(name) {
  const markedName = testContext.markName(name);
  return trelloClient
    .post('/boards', null, {
      params: {
        ...buildBoardPayload({ name: markedName }),
        idOrganization: configuration.trelloWorkspaceId,
      },
    })
    .then(async (response) => {
      const board = response.data;
      if (typeof board?.id === 'string') {
        trackCreated('boards', board, markedName);
      }
      if (response.data?.idOrganization !== configuration.trelloWorkspaceId) {
        const error = new Error('Created board is outside TRELLO_WORKSPACE_ID');
        if (typeof board?.id === 'string') {
          try {
            await cleanupOwnedBoards([board.id]);
          } catch (cleanupError) {
            throw new AggregateError(
              [error, cleanupError],
              'Board validation and cleanup failed'
            );
          }
        }
        throw error;
      }
      return response;
    });
}

async function runBoardLifecycle(name) {
  let boardId;
  let deleted = false;
  try {
    const created = await createBoardInWorkspace(name);
    boardId = created.data.id;
    expectRunOwnedBoard(created, {
      idOrganization: configuration.trelloWorkspaceId,
    });
    const path = `/boards/${boardId}`;
    const retrieved = await trelloClient.get(path);
    expectRunOwnedBoard(retrieved, { id: boardId });
    const updated = await trelloClient.put(path, null, {
      params: { name: `${name} updated`, desc: 'E2E updated description' },
    });
    expectSuccess(updated);
    expect(updated.data).toMatchObject({
      id: boardId,
      name: `${name} updated`,
      desc: 'E2E updated description',
    });
    const persisted = await trelloClient.get(path);
    expectSuccess(persisted);
    expect(persisted.data).toMatchObject({
      id: boardId,
      name: `${name} updated`,
      desc: 'E2E updated description',
    });
    const removed = await trelloClient.delete(path);
    deleted = removed.status === 200;
    expect(deleted).toBe(true);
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
