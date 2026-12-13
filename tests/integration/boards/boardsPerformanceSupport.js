const path = require('node:path');

const ENV_KEYS = [
  'DOTENV_CONFIG_PATH',
  'TRELLO_BASE_URL',
  'TRELLO_WORKSPACE_ID',
  'TRELLO_API_KEY',
  'TRELLO_TOKEN',
  'TEST_STEP_DELAY_MS',
];

function saveEnvironment() {
  return Object.fromEntries(ENV_KEYS.map((key) => [key, process.env[key]]));
}

function restoreEnvironment(saved) {
  for (const [key, value] of Object.entries(saved)) {
    if (value === undefined) delete process.env[key];
    else process.env[key] = value;
  }
}
const { createBoardHttpServer } = require('./boardHttpMockServer');

async function createBoardsPerformanceFixture() {
  const savedEnv = saveEnvironment();
  process.env.DOTENV_CONFIG_PATH = path.join(
    require('node:os').tmpdir(),
    'no-board-performance-env'
  );
  process.env.TRELLO_WORKSPACE_ID = 'local-mock-workspace';
  process.env.TRELLO_API_KEY = '';
  process.env.TRELLO_TOKEN = '';
  process.env.TEST_STEP_DELAY_MS = '0';

  const trelloClient = require('../../../src/api/trelloClient');
  const { testContext } = require('../../../src/context/testContext');
  const {
    createTestBoard,
    createTestList,
    cleanupOwnedBoards,
  } = require('../../../src/hooks');
  const previousClient = {
    baseURL: trelloClient.defaults.baseURL,
    validateStatus: trelloClient.defaults.validateStatus,
  };
  const previousContext = testContext.snapshot();
  const ownsContext = previousContext.runId === null;
  const hasResources = Object.values(previousContext.resources).some(
    (items) => items.length > 0
  );
  if (hasResources) {
    restoreEnvironment(savedEnv);
    throw new Error(
      'Board HTTP performance fixture requires an empty resource context'
    );
  }

  const mock = createBoardHttpServer();
  let board;
  try {
    await new Promise((resolve, reject) => {
      mock.server.once('error', reject);
      mock.server.listen(0, '127.0.0.1', resolve);
    });
    const address = mock.server.address();
    if (address.address !== '127.0.0.1')
      throw new Error('HTTP mock must bind to 127.0.0.1');
    process.env.TRELLO_BASE_URL = `http://127.0.0.1:${address.port}`;
    trelloClient.defaults.baseURL = process.env.TRELLO_BASE_URL;
    trelloClient.defaults.validateStatus = () => true;
    if (ownsContext) {
      testContext.begin({ datasetId: 'board-http-performance' });
    }
    board = await createTestBoard({ name: 'Board HTTP Performance Fixture' });
    await createTestList({
      boardId: board.id,
      name: 'Nested Performance List',
    });
  } catch (startupError) {
    let cleanupError;
    try {
      const createdBoards = testContext.getResources('boards');
      if (createdBoards.length) await cleanupOwnedBoards(createdBoards);
    } catch (error) {
      cleanupError = error;
    } finally {
      if (mock.server.listening)
        await new Promise((resolve) => mock.server.close(resolve));
      trelloClient.defaults.baseURL = previousClient.baseURL;
      trelloClient.defaults.validateStatus = previousClient.validateStatus;
      if (ownsContext) testContext.reset();
      restoreEnvironment(savedEnv);
    }
    if (cleanupError) {
      throw new AggregateError(
        [startupError, cleanupError],
        'Board performance setup and owned cleanup failed'
      );
    }
    throw startupError;
  }

  return {
    savedEnv,
    trelloClient,
    testContext,
    previousClient,
    previousContext,
    ownsContext,
    mock,
    board,
  };
}
module.exports = {
  createBoardsPerformanceFixture,
  restoreEnvironment,
  saveEnvironment,
};
