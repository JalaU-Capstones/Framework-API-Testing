const fs = require('node:fs');
const path = require('node:path');
const { sanitizeLogValue } = require('./logSanitizer');

const LOG_LEVELS = new Set(['debug', 'info', 'warn', 'error']);

function createTestLogEntry({
  timestamp = new Date().toISOString(),
  runId = process.env.JEST_LOG_RUN_ID || 'local',
  workerId = process.env.JEST_WORKER_ID || '0',
  level = 'info',
  event,
  testCaseId = 'unknown',
  details = {},
} = {}) {
  if (!LOG_LEVELS.has(level)) {
    throw new TypeError(`Unsupported log level: ${level}`);
  }
  if (
    typeof event !== 'string' ||
    !/^[a-z][a-z0-9]*(\.[a-z][a-z0-9]*)+$/.test(event)
  ) {
    throw new TypeError('event must be a lower-case dot-separated name');
  }

  return sanitizeLogValue({
    timestamp,
    runId,
    workerId,
    level,
    event,
    testCaseId: testCaseId || 'unknown',
    details,
  });
}

function appendLogEntry(entry, filePath = process.env.JEST_LOG_FILE) {
  const workerDirectory = process.env.JEST_LOG_WORKER_DIRECTORY;
  const targetPath =
    workerDirectory && filePath === process.env.JEST_LOG_FILE
      ? path.join(workerDirectory, `worker-${entry.workerId}.jsonl`)
      : filePath;

  if (!targetPath) {
    return false;
  }

  fs.mkdirSync(path.dirname(targetPath), { recursive: true });
  fs.appendFileSync(targetPath, `${JSON.stringify(entry)}\n`, {
    encoding: 'utf8',
    flag: 'a',
  });
  return true;
}

function logTestEvent(entry, logger = console) {
  const normalizedEntry = createTestLogEntry(entry);
  const log = logger[normalizedEntry.level];

  if (typeof log !== 'function') {
    throw new TypeError(`Unsupported log level: ${normalizedEntry.level}`);
  }

  const serializedEntry = JSON.stringify(normalizedEntry);
  appendLogEntry(normalizedEntry);
  log.call(logger, serializedEntry);
  return normalizedEntry;
}

module.exports = {
  appendLogEntry,
  createTestLogEntry,
  logTestEvent,
};
