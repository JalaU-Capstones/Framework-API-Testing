const axios = require('axios');
const fs = require('node:fs');
const configuration = require('../config/configuration');
const {
  schedule,
  recordHeaders,
  recordRateLimitResponse,
} = require('../utils/outboundScheduler');
const { waitForThrottleBackoff } = require('../utils/boardThrottleBackoff');

// Singleton request manager: Node caches this module, so every consumer that
// requires it receives the same Axios instance. This is the only file allowed
// to import axios.
const trelloClient = axios.create({
  baseURL: configuration.trelloBaseUrl,
});
let boardMutationsStopped = false;
let liveMutationsStopped = false;

function fullRunStopFile() {
  return process.env.TEST_STOP_ALL_MUTATIONS_ON_429 === '1' &&
    process.env.TEST_RUN_LEDGER_FILE
    ? `${process.env.TEST_RUN_LEDGER_FILE}.mutations-stopped`
    : undefined;
}

function stopLiveMutations() {
  liveMutationsStopped = true;
  const stopFile = fullRunStopFile();
  if (!stopFile) return;
  try {
    fs.writeFileSync(stopFile, 'Live rate limit; writes stopped.\n', {
      flag: 'wx',
      mode: 0o600,
    });
  } catch (error) {
    if (error.code !== 'EEXIST') throw error;
  }
}

function isBoardMutation(config) {
  const method = (config.method || 'get').toLowerCase();
  if (!['post', 'put', 'patch'].includes(method)) return false;
  const url = new URL(
    config.url || '',
    config.baseURL || configuration.trelloBaseUrl
  );
  const pathname = decodeURIComponent(url.pathname);
  return /(?:^|\/)boards(?:\/|$)/i.test(pathname);
}

function credentialParams() {
  const credentials = {};

  if (configuration.trelloApiKey) {
    credentials.key = configuration.trelloApiKey;
  }

  if (configuration.trelloToken) {
    credentials.token = configuration.trelloToken;
  }

  return credentials;
}

// Credentials are read per request. A caller can override `key`/`token` through
// `params`, or omit them entirely with `{ skipAuth: true }` (negative tests).
trelloClient.interceptors.request.use((config) => {
  const credentials = config.skipAuth ? {} : credentialParams();

  const params =
    config.params &&
    typeof config.params === 'object' &&
    !Array.isArray(config.params)
      ? config.params
      : {};

  config.params = { ...credentials, ...params };

  return config;
});

trelloClient.interceptors.request.use(async (config) => {
  const result = await schedule(config);
  config.__outbound = result;
  return config;
});

trelloClient.interceptors.request.use((config) => {
  const stopFile = fullRunStopFile();
  if (
    (liveMutationsStopped || (stopFile && fs.existsSync(stopFile))) &&
    ['post', 'put', 'patch'].includes(config.method)
  ) {
    const error = new Error('Live mutations stopped after a rate limit');
    error.code = 'LIVE_MUTATIONS_STOPPED';
    throw error;
  }
  if (boardMutationsStopped && isBoardMutation(config)) {
    const error = new Error('Board mutations stopped after a live 429');
    error.code = 'BOARD_MUTATIONS_STOPPED';
    throw error;
  }
  return config;
});

trelloClient.interceptors.response.use(
  async (response) => {
    response.__rateLimitHeaders = recordHeaders(response.headers);
    const body =
      typeof response.data === 'string'
        ? response.data
        : JSON.stringify(response.data || '');
    const limited =
      response.status === 429 || /API_(KEY|TOKEN)_LIMIT_EXCEEDED/i.test(body);
    const live = Boolean(
      configuration.trelloWorkspaceId &&
      configuration.trelloApiKey &&
      configuration.trelloToken
    );
    if (live && response.status === 429) boardMutationsStopped = true;
    if (live && limited && process.env.TEST_STOP_ALL_MUTATIONS_ON_429 === '1') {
      stopLiveMutations();
    }
    if (live && limited) {
      await recordRateLimitResponse(429, response.headers);
      await waitForThrottleBackoff(response.headers);
    }
    return response;
  },
  async (error) => {
    if (error.response) {
      error.__rateLimitHeaders = recordHeaders(error.response.headers);
      const body =
        typeof error.response.data === 'string'
          ? error.response.data
          : JSON.stringify(error.response.data || '');
      const limited =
        error.response.status === 429 ||
        /API_(KEY|TOKEN)_LIMIT_EXCEEDED/i.test(body);
      const live = Boolean(
        configuration.trelloWorkspaceId &&
        configuration.trelloApiKey &&
        configuration.trelloToken
      );
      if (live && error.response.status === 429) boardMutationsStopped = true;
      if (
        live &&
        limited &&
        process.env.TEST_STOP_ALL_MUTATIONS_ON_429 === '1'
      ) {
        stopLiveMutations();
      }
      if (live && limited) {
        await recordRateLimitResponse(429, error.response.headers);
        await waitForThrottleBackoff(error.response.headers);
      }
    }
    throw error;
  }
);

module.exports = trelloClient;
