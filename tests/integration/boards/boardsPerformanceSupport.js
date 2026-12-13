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
  const { createTestBoard, createTestList } = require('../../../src/hooks');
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

  return {
    savedEnv,
    trelloClient,
    testContext,
    createTestBoard,
    createTestList,
    previousClient,
    previousContext,
    ownsContext,
  };
}
module.exports = {
  createBoardsPerformanceFixture,
  restoreEnvironment,
  saveEnvironment,
};
