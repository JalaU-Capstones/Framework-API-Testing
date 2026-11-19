const crypto = require('node:crypto');
const path = require('node:path');
const configuration = require('../config/configuration');
const { createTestLogEntry, logTestEvent } = require('./logger');

module.exports = async function setupLogRun() {
  const runId = `${Date.now().toString(36)}-${crypto.randomUUID()}`;
  const logDirectory = path.resolve(configuration.testLogDirectory);
  const logFile = path.join(logDirectory, `${runId}.jsonl`);
  const workerDirectory = path.join(logDirectory, '.workers', runId);

  process.env.JEST_LOG_RUN_ID = runId;
  process.env.JEST_LOG_FILE = logFile;
  process.env.JEST_LOG_WORKER_DIRECTORY = workerDirectory;
  process.env.JEST_WORKER_ID = '0';
  process.env.JEST_LOG_STARTED_AT = String(Date.now());

  logTestEvent(
    createTestLogEntry({
      event: 'run.started',
      testCaseId: 'jest',
      details: { startedAt: process.env.JEST_LOG_STARTED_AT },
    })
  );
};
