const { randomUUID } = require('node:crypto');
const os = require('node:os');
const trelloClient = require('../../../src/api/trelloClient');
const configuration = require('../../../src/config/configuration');
const { testContext } = require('../../../src/context/testContext');
const {
  cleanupChecklists,
  cleanupOwnedBoards,
  createTestBoard,
  createTestCard,
  createTestChecklist,
  createTestList,
} = require('../../../src/hooks');
const { IDS, createChecklistsMockServer } = require('./checklistsMockServer');

function isMockMode() {
  return (
    process.env.PERFORMANCE_API_MODE === 'mock' ||
    Boolean(process.env.MOCK_URL?.trim())
  );
}

/**
 * One board/list/card fixture shared by the checklist scope suites.
 * Mock mode starts the offline double; live mode creates three owned
 * resources (counted against quota, never against latency) and deletes only
 * the board it created. Every checklist goes through the ownership hooks.
 */
function createChecklistsScopeEnvironment() {
  const mockMode = isMockMode();
  const runId = randomUUID();
  const original = {};
  const fixture = { requests: 0, error: null };
  let server;
  let env;

  // validateStatus is left untouched so hooks fail on HTTP errors exactly as
  // they do live; cases that expect an error pass validateStatus themselves.
  async function startMock() {
    server = createChecklistsMockServer();
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
    original.baseURL = trelloClient.defaults.baseURL;
    original.key = process.env.TRELLO_API_KEY;
    original.token = process.env.TRELLO_TOKEN;
    trelloClient.defaults.baseURL = `http://127.0.0.1:${server.address().port}`;
    process.env.TRELLO_API_KEY = '';
    process.env.TRELLO_TOKEN = '';
    return { boardId: IDS.board, listId: IDS.list, cardId: IDS.card };
  }

  async function startLive() {
    const board = await createTestBoard({
      name: `SQE3 TEST-Checklists scope ${runId}`,
      description: 'Temporary Checklists scope test board',
    });
    fixture.requests += 1;
    const list = await createTestList({
      boardId: board.id,
      name: 'Checklist scope',
    });
    fixture.requests += 1;
    const card = await createTestCard({
      name: 'Checklist scope card',
      listId: list.id,
    });
    fixture.requests += 1;
    return { boardId: board.id, listId: list.id, cardId: card.id };
  }

  async function setup() {
    try {
      env = mockMode ? await startMock() : await startLive();
    } catch (error) {
      fixture.error = error;
      process.stderr.write(`[checklists scope setup] ${error.message}\n`);
    }
  }

  function requireEnv() {
    if (!env) {
      const cause = fixture.error?.message || 'not created';
      throw new Error(`Checklists scope fixture unavailable: ${cause}`);
    }
    return env;
  }

  async function createChecklist(name) {
    const { cardId } = requireEnv();
    return createTestChecklist({ name, cardId });
  }

  // Deletes only checklists this run registered and that still exist.
  async function cleanupOwnedChecklists() {
    const ids = testContext
      .getResources('checklists')
      .filter((id) => testContext.isOwned('checklists', id));
    if (ids.length > 0) await cleanupChecklists(ids);
    return ids.length;
  }

  async function teardown() {
    const cleanup = { checklists: 0, boards: 0 };
    try {
      // Live: deleting the owned board removes its checklists, so no extra
      // DELETE per checklist is spent; they are only untracked.
      if (env && mockMode) cleanup.checklists = await cleanupOwnedChecklists();
    } finally {
      if (server) {
        await new Promise((resolve) => server.close(resolve));
        trelloClient.defaults.baseURL = original.baseURL;
        process.env.TRELLO_API_KEY = original.key ?? '';
        process.env.TRELLO_TOKEN = original.token ?? '';
      } else if (env?.boardId) {
        await cleanupOwnedBoards([env.boardId]);
        testContext.untrackChildren('checklists', env.cardId);
        cleanup.boards = 1;
      }
    }
    return cleanup;
  }

  return {
    get server() {
      return server;
    },
    get fixture() {
      return fixture;
    },
    environment: () => ({
      mode: mockMode ? 'mock' : 'live',
      workspace: mockMode ? null : configuration.trelloWorkspaceId,
      delayMs: process.env.TEST_STEP_DELAY_MS ?? (mockMode ? '0' : '1000'),
      node: process.version,
      jest: require('jest/package.json').version,
      os: `${os.platform()} ${os.release()}`,
      runner: process.env.CI ? 'gitlab-ci' : 'local',
      timestamp: new Date().toISOString(),
    }),
    mockMode,
    cleanupOwnedChecklists,
    createChecklist,
    requireEnv,
    setup,
    teardown,
  };
}

module.exports = { createChecklistsScopeEnvironment };
