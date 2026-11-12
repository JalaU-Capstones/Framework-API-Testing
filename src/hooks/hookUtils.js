const { createTestLogEntry, logTestEvent } = require('../utils/logger');

function logHookEvent(level, event, hookName, details = {}) {
  logTestEvent(
    createTestLogEntry({
      level,
      event,
      testCaseId: hookName,
      details,
    })
  );
}

async function executeHook(hookName, operation) {
  logHookEvent('info', 'hook.started', hookName);

  try {
    const result = await operation();
    logHookEvent('info', 'hook.completed', hookName);
    return result;
  } catch (error) {
    logHookEvent('error', 'hook.failed', hookName, {
      message: error.message,
    });
    throw error;
  }
}

function validateIdentifier(identifier, identifierName) {
  if (typeof identifier !== 'string' || !identifier.trim()) {
    throw new TypeError(`${identifierName} must be a non-empty string`);
  }
}

function validateName(name) {
  if (typeof name !== 'string' || !name.trim()) {
    throw new TypeError('name must be a non-empty string');
  }
}

async function cleanupResources(resourceIds, deleteResource, resourceName) {
  if (!Array.isArray(resourceIds)) {
    throw new TypeError(`${resourceName} IDs must be an array`);
  }

  const ids = [
    ...new Set(resourceIds.filter((resourceId) => resourceId != null)),
  ];
  ids.forEach((resourceId) =>
    validateIdentifier(resourceId, `${resourceName} ID`)
  );

  const results = await Promise.allSettled(ids.map(deleteResource));
  const failures = results.filter((result) => result.status === 'rejected');

  if (failures.length > 0) {
    throw new AggregateError(
      failures.map((failure) => failure.reason),
      `${resourceName} cleanup failed for ${failures.length} of ${ids.length} resources`
    );
  }

  return results.map((result) => result.value);
}

module.exports = {
  cleanupResources,
  executeHook,
  validateIdentifier,
  validateName,
};
