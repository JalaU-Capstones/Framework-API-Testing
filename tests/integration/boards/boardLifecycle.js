const trelloClient = require('../../../src/api/trelloClient');
const { cleanupBoards } = require('../../../src/hooks');
const { buildBoardPayload } = require('../../../src/utils/testDataFactory');

async function runBoardLifecycle(name) {
  let boardId;
  let deleted = false;
  try {
    const created = await trelloClient.post('/boards', null, {
      params: buildBoardPayload({ name }),
    });
    boardId = created.data.id;
    const path = `/boards/${boardId}`;
    const retrieved = await trelloClient.get(path);
    const updated = await trelloClient.put(path, null, {
      params: { name: `${name} updated`, desc: 'E2E updated description' },
    });
    const persisted = await trelloClient.get(path);
    const removed = await trelloClient.delete(path);
    deleted = removed.status === 200;
    const missing = await trelloClient.get(path, {
      validateStatus: () => true,
    });
    return { created, retrieved, updated, persisted, removed, missing };
  } finally {
    await cleanupBoards(deleted ? [] : [boardId]);
  }
}

module.exports = { runBoardLifecycle };
