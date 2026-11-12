function createTestLogEntry({
  level = 'info',
  event,
  testCaseId,
  details = {},
}) {
  return {
    timestamp: new Date().toISOString(),
    level,
    event,
    testCaseId,
    details,
  };
}

function logTestEvent(entry, logger = console) {
  const log = logger[entry.level];

  if (typeof log !== 'function') {
    throw new TypeError(`Unsupported log level: ${entry.level}`);
  }

  log.call(logger, JSON.stringify(entry));
}

module.exports = {
  createTestLogEntry,
  logTestEvent,
};
