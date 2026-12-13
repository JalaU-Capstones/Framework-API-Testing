const axios = require('axios');
const configuration = require('../config/configuration');
const {
  schedule,
  recordHeaders,
  recordRateLimitResponse,
} = require('../utils/outboundScheduler');

// Singleton request manager: Node caches this module, so every consumer that
// requires it receives the same Axios instance. This is the only file allowed
// to import axios.
const trelloClient = axios.create({
  baseURL: configuration.trelloBaseUrl,
});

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

trelloClient.interceptors.response.use(
  async (response) => {
    response.__rateLimitHeaders = recordHeaders(response.headers);
    await recordRateLimitResponse(response.status, response.headers);
    return response;
  },
  async (error) => {
    if (error.response) {
      error.__rateLimitHeaders = recordHeaders(error.response.headers);
      await recordRateLimitResponse(
        error.response.status,
        error.response.headers
      );
    }
    throw error;
  }
);

module.exports = trelloClient;
