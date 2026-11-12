const axios = require('axios');
const configuration = require('../config/configuration');

const trelloClient = axios.create({
  baseURL: configuration.trelloBaseUrl,
});

trelloClient.interceptors.request.use((config) => {
  config.params = { ...config.params };

  if (configuration.trelloApiKey) {
    config.params.key = configuration.trelloApiKey;
  }

  if (configuration.trelloToken) {
    config.params.token = configuration.trelloToken;
  }

  return config;
});

module.exports = trelloClient;
