const { randomUUID } = require('node:crypto');
const trelloClient = require('../../../src/api/trelloClient');
const cardService = require('../../../src/cards/cardService');
const {
  cleanupOwnedBoards,
  createTestBoard,
  createTestCard,
} = require('../../../src/hooks');
const { testContext } = require('../../../src/context/testContext');
const { IDS, createCardsScopeMockServer } = require('./cardsScopeMockServer');

function isMockMode() {
  return (
    process.env.PERFORMANCE_API_MODE === 'mock' ||
    Boolean(process.env.MOCK_URL?.trim())
  );
}

/**
 * Provides two boards, three lists and the token owner so the cards scope
 * tests can run against the local mock or against a live workspace.
 * Live mode only creates (and later removes) its own temporary boards.
 */
function createCardsScopeEnvironment({
  createServer = createCardsScopeMockServer,
} = {}) {
  const mockMode = isMockMode();
  const runId = randomUUID();
  const ownedBoards = [];
  const original = {};
  let server;
  let env;

  async function createList(name, boardId) {
    const { data } = await trelloClient.post('/lists', null, {
      params: { name, idBoard: boardId },
    });
    return data.id;
  }

  async function createOwnedBoard(suffix) {
    const board = await createTestBoard({
      name: `SQE3 TEST-Cards scope ${suffix} ${runId}`,
      description: 'Temporary Cards scope integration test board',
    });
    ownedBoards.push(board.id);
    return board.id;
  }

  async function startMock() {
    server = createServer();
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
    original.baseURL = trelloClient.defaults.baseURL;
    original.validateStatus = trelloClient.defaults.validateStatus;
    original.key = process.env.TRELLO_API_KEY;
    original.token = process.env.TRELLO_TOKEN;
    trelloClient.defaults.baseURL = `http://127.0.0.1:${server.address().port}`;
    trelloClient.defaults.validateStatus = () => true;
    process.env.TRELLO_API_KEY = '';
    process.env.TRELLO_TOKEN = '';
    return {
      boardA: IDS.boardMain,
      boardB: IDS.boardAlt,
      listA: IDS.listMain,
      listB: IDS.listSecond,
      listOther: IDS.listAlt,
    };
  }

  async function startLive() {
    const boardA = await createOwnedBoard('A');
    const boardB = await createOwnedBoard('B');
    return {
      boardA,
      boardB,
      listA: await createList('Scope A1', boardA),
      listB: await createList('Scope A2', boardA),
      listOther: await createList('Scope B1', boardB),
    };
  }

  async function setup() {
    env = mockMode ? await startMock() : await startLive();
    const me = await trelloClient.get('/members/me', {
      params: { fields: 'id' },
    });
    env.memberId = me.data.id;
  }

  async function teardown() {
    if (server) {
      await new Promise((resolve) => server.close(resolve));
      trelloClient.defaults.baseURL = original.baseURL;
      trelloClient.defaults.validateStatus = original.validateStatus;
      process.env.TRELLO_API_KEY = original.key ?? '';
      process.env.TRELLO_TOKEN = original.token ?? '';
    }
    if (ownedBoards.length > 0) await cleanupOwnedBoards(ownedBoards);
  }

  async function makeCard(label) {
    const name = testContext.uniqueName(label);
    if (mockMode) {
      const markedName = testContext.markName(name);
      const { data } = await cardService.createCard({
        name: markedName,
        idList: env.listA,
      });
      if (data?.id) {
        testContext.track('cards', data.id, {
          name: markedName,
          parentId: env.listA,
        });
      }
      return data;
    }
    // createTestCard marks the name and tracks the card for cleanup itself.
    return createTestCard({ name, listId: env.listA });
  }

  return {
    get env() {
      return env;
    },
    get server() {
      return server;
    },
    mockMode,
    setup,
    teardown,
    makeCard,
  };
}

module.exports = { createCardsScopeEnvironment };
