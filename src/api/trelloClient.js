require('dotenv').config({ quiet: true });

const axios = require('axios');

const trelloClient = axios.create({
  baseURL: process.env.TRELLO_BASE_URL || 'https://api.trello.com/1',
});

trelloClient.interceptors.request.use((config) => {
  config.params = { ...config.params };

  if (process.env.TRELLO_API_KEY) {
    config.params.key = process.env.TRELLO_API_KEY;
  }

  if (process.env.TRELLO_TOKEN) {
    config.params.token = process.env.TRELLO_TOKEN;
  }

  return config;
});

module.exports = trelloClient;
