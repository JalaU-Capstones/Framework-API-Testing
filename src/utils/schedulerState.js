const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const crypto = require('node:crypto');
const configuration = require('../config/configuration');

function stateDirectory() {
  // The API key owns the shared ceiling across token and workspace changes.
  const key = configuration.trelloApiKey || 'offline';
  const hash = crypto
    .createHash('sha256')
    .update(key)
    .digest('hex')
    .slice(0, 12);
  return path.join(os.tmpdir(), `framework-api-scheduler-${hash}`);
}

function isLiveConfiguration() {
  return Boolean(
    configuration.trelloWorkspaceId &&
    configuration.trelloApiKey &&
    configuration.trelloToken
  );
}

function readState(stateFile, now = Date.now()) {
  let saved = {};
  try {
    saved = JSON.parse(fs.readFileSync(stateFile, 'utf8'));
  } catch (error) {
    if (error.code === 'ENOENT') return {};
    if (error instanceof SyntaxError) {
      throw new Error(`Invalid outbound scheduler state: ${stateFile}`, {
        cause: error,
      });
    }
    throw error;
  }

  const state = {};
  for (const [name, value] of Object.entries(saved)) {
    if (name === 'cooldownUntil' && Number.isFinite(value)) {
      state.cooldownUntil = value;
    } else if (Array.isArray(value)) {
      state[name] = value.filter(
        (timestamp) => Number.isFinite(timestamp) && now - timestamp < 10000
      );
    }
  }
  return state;
}

module.exports = { isLiveConfiguration, readState, stateDirectory };
