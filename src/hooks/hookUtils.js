const { createTestLogEntry, logTestEvent } = require('../utils/logger');
const { testContext } = require('../context/testContext');
const trelloClient = require('../api/trelloClient');
const { recordCreated } = require('../utils/runLedger');
const { retryTransientRequest } = require('../utils/retry');

class OwnershipError extends Error {
  constructor(type, id) {
    super(
      `Refusing to delete ${type} ${id}: it is not owned by this run (not registered or missing the run mark)`
    );
    this.name = 'OwnershipError';
  }
}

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
    const details = {
      message: error.message,
      status: error.response?.status,
      method: error.config?.method?.toUpperCase(),
      url: error.config?.url,
      baseURL: error.config?.baseURL,
      params: error.config?.params,
      response: error.response?.data,
    };

    logHookEvent('error', 'hook.failed', hookName, details);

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
    const failedIds = results
      .map((result, index) => ({ result, id: ids[index] }))
      .filter(({ result }) => result.status === 'rejected')
      .map(({ id }) => id);
    throw new AggregateError(
      failures.map((failure) => failure.reason),
      `${resourceName} cleanup failed for ${failures.length} of ${ids.length} resources (IDs: ${failedIds.join(', ')})`
    );
  }

  return results.map((result) => result.value);
}

function assertOwned(type, id) {
  if (!testContext.isOwned(type, id)) {
    throw new OwnershipError(type, id);
  }
}

// Same as cleanupResources, but every ID must be owned by this run before any
// request is sent. Foreign IDs are reported as failures, never deleted.
function cleanupOwnedResources(type, resourceIds, deleteResource, name) {
  return cleanupResources(
    resourceIds,
    async (id) => {
      if (type === 'boards' && !testContext.isOwned(type, id)) {
        try {
          const response = await trelloClient.get(
            `/boards/${encodeURIComponent(id)}`
          );
          if (response?.status === 404) {
            return null;
          }
        } catch (error) {
          if (error.response?.status === 404) {
            return null;
          }
          throw error;
        }
      }
      assertOwned(type, id);
      return deleteResource(id);
    },
    name
  );
}

// Records a created resource (and the name it was created with) in the test
// context and in the run ledger, then returns the API payload.
function trackCreated(type, data, name, parentId) {
  testContext.track(type, data?.id, { name, parentId });
  recordCreated(type, data?.id, name);
  return data;
}

// Removes a deleted resource from the test context and returns the payload.
function releaseDeleted(type, id, data) {
  testContext.untrack(type, id);
  return data;
}

async function deleteTrackedResource(type, id, path) {
  try {
    const { data } = await retryTransientRequest(() =>
      trelloClient.delete(path)
    );
    return releaseDeleted(type, id, data);
  } catch (error) {
    if (error.response?.status === 404) {
      return releaseDeleted(type, id, null);
    }
    throw error;
  }
}

module.exports = {
  OwnershipError,
  assertOwned,
  cleanupOwnedResources,
  cleanupResources,
  deleteTrackedResource,
  releaseDeleted,
  trackCreated,
  executeHook,
  validateIdentifier,
  validateName,
};
