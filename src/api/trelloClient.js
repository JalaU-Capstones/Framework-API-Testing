const axios = require('axios');
const configuration = require('../config/configuration');
const { schedule, recordHeaders } = require('../utils/outboundScheduler');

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
  (response) => {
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
    if (live && limited) {
      const retries = response.config.__trelloRetryCount || 0;
      if (retries < 3) {
        response.config.__trelloRetryCount = retries + 1;
        const retryAfter = Number(
          response.headers?.['retry-after'] ||
            response.headers?.['Retry-After'] ||
            0
        );
        const delay = retryAfter > 0 ? retryAfter * 1000 : 1000 * 2 ** retries;
        return new Promise((resolve) =>
          setTimeout(
            () => resolve(trelloClient.request(response.config)),
            delay
          )
        );
      }
    }
    return response;
  },
  (error) => {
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
      if (live && limited) {
        const retries = error.config?.__trelloRetryCount || 0;
        if (retries < 3 && error.config) {
          error.config.__trelloRetryCount = retries + 1;
          const retryAfter = Number(
            error.response.headers?.['retry-after'] ||
              error.response.headers?.['Retry-After'] ||
              0
          );
          const delay =
            retryAfter > 0 ? retryAfter * 1000 : 1000 * 2 ** retries;
          return new Promise((resolve) =>
            setTimeout(() => resolve(trelloClient.request(error.config)), delay)
          );
        }
      }
    }
    throw error;
  }
);

module.exports = trelloClient;
