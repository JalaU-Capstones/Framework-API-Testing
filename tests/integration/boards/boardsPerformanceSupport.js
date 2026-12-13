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

module.exports = { restoreEnvironment, saveEnvironment };
