require('dotenv').config({ quiet: true });

function getNonNegativeInteger(name, defaultValue) {
  const value = process.env[name];
  if (value === undefined || value === '') {
    return defaultValue;
  }

  const parsedValue = Number(value);
  if (!Number.isInteger(parsedValue) || parsedValue < 0) {
    throw new TypeError(`${name} must be a non-negative integer`);
  }

  return parsedValue;
}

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
    return process.env.TRELLO_WORKSPACE_ID?.trim() || '';
  },
  get testLogDirectory() {
    return process.env.TEST_LOG_DIRECTORY || 'reports/logs';
  },
  get testReportDirectory() {
    return process.env.TEST_REPORT_DIRECTORY || 'reports/summary';
  },
  get testLogMaxAgeDays() {
    return getNonNegativeInteger('TEST_LOG_MAX_AGE_DAYS', 30);
  },
  get testLogMaxRetainedRuns() {
    return getNonNegativeInteger('TEST_LOG_MAX_RETAINED_RUNS', 20);
  },
});

module.exports = configuration;
