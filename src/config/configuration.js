require('dotenv').config({ quiet: true });

const configuration = Object.freeze({
  get trelloBaseUrl() {
    return process.env.TRELLO_BASE_URL || 'https://api.trello.com/1';
  },
  get trelloApiKey() {
    return process.env.TRELLO_API_KEY || '';
  },
  get trelloToken() {
    return process.env.TRELLO_TOKEN || '';
  },
  get trelloWorkspaceId() {
    return process.env.TRELLO_WORKSPACE_ID || '';
  },
});

module.exports = configuration;
