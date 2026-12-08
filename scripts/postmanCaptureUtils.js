const REQUIRED_CLEANUP_ASSERTIONS = [
  'Generated fixtures are fully cleaned and workspace boards are unchanged',
  'No Trello workspaces were created',
];

function getRequestItems(items, results = []) {
  for (const item of items) {
    if (Array.isArray(item.item)) {
      getRequestItems(item.item, results);
    } else if (item.request?.method) {
      results.push(item);
    }
  }
  return results;
}

function requestKey(name, method) {
  return `${String(method).toUpperCase()}\u0000${name}`;
}

function buildItemQueues(items) {
  const queues = new Map();
  for (const item of items) {
    const key = requestKey(item.name, item.request.method);
    queues.set(key, [...(queues.get(key) || []), item]);
  }
  return queues;
}

function buildVariableMap(collection, env) {
  const variables = Object.fromEntries(
    (collection.variable || []).map(({ key, value }) => [key, value])
  );
  return {
    ...variables,
    baseUrl: env.TRELLO_BASE_URL || variables.baseUrl,
    apiKey: env.TRELLO_API_KEY,
    apiToken: env.TRELLO_TOKEN,
    TRELLO_API_KEY: env.TRELLO_API_KEY,
    TRELLO_TOKEN: env.TRELLO_TOKEN,
    TRELLO_WORKSPACE_ID: env.TRELLO_WORKSPACE_ID,
    workspaceId: env.TRELLO_WORKSPACE_ID,
    idOrganization: env.TRELLO_WORKSPACE_ID,
  };
}

function buildEnvironment(env, variables) {
  const values = {
    TRELLO_API_KEY: env.TRELLO_API_KEY,
    TRELLO_TOKEN: env.TRELLO_TOKEN,
    TRELLO_WORKSPACE_ID: env.TRELLO_WORKSPACE_ID,
    baseUrl: variables.baseUrl,
    apiKey: env.TRELLO_API_KEY,
    apiToken: env.TRELLO_TOKEN,
    workspaceId: env.TRELLO_WORKSPACE_ID,
    idOrganization: env.TRELLO_WORKSPACE_ID,
  };
  return {
    name: 'Sanitized response capture',
    values: Object.entries(values).map(([key, value]) => ({
      key,
      value,
      type: /key|token/i.test(key) ? 'secret' : 'default',
    })),
  };
}

function resolveVariables(value, variables) {
  return value.replace(/{{([^}]+)}}/g, (placeholder, key) => {
    if (!(key in variables)) {
      return placeholder;
    }
    return key === 'baseUrl'
      ? String(variables[key])
      : encodeURIComponent(String(variables[key]));
  });
}

function validateCaptureEnvironment(env) {
  const missing = [
    'TRELLO_API_KEY',
    'TRELLO_TOKEN',
    'TRELLO_WORKSPACE_ID',
  ].filter(
    (key) =>
      !env[key] ||
      /^your_.*_here$/i.test(env[key]) ||
      /^<YOUR_[^>]+>$/i.test(env[key])
  );
  if (missing.length > 0) {
    throw new Error(
      `Missing or placeholder environment variables: ${missing.join(', ')}`
    );
  }
}

function validateCleanup(summary) {
  const executions = summary.run.executions || [];
  const finalCleanup = executions
    .slice()
    .reverse()
    .find(({ item }) => item?.name === 'Cleanup: Remove generated fixtures');
  const assertions = finalCleanup?.assertions || [];
  const cleanupPassed = REQUIRED_CLEANUP_ASSERTIONS.every((required) =>
    assertions.some(({ assertion, error }) => assertion === required && !error)
  );
  if (!cleanupPassed) {
    throw new Error(
      'Final workspace cleanup verification did not pass; examples were not saved.'
    );
  }
  const failureCount = summary.run.failures?.length || 0;
  if (failureCount > 0) {
    throw new Error(
      `The collection reported ${failureCount} test/request failure(s); examples were not saved.`
    );
  }
}

module.exports = {
  buildEnvironment,
  buildItemQueues,
  buildVariableMap,
  getRequestItems,
  resolveVariables,
  requestKey,
  validateCleanup,
  validateCaptureEnvironment,
};
