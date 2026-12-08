const { createMockResponseName } = require('./postmanResponseExample');
const { getMockRoutes } = require('./postmanMockServer');

const RESPONSE_NAME_HEADER = 'x-mock-response-name';
const RESPONSE_CODE_HEADER = 'x-mock-response-code';

function addMockHeaders(collection) {
  function visit(items) {
    for (const item of items || []) {
      if (Array.isArray(item.item)) {
        visit(item.item);
        continue;
      }
      if (!item.request?.method) {
        continue;
      }
      item.request.header = (item.request.header || []).filter(
        ({ key }) =>
          ![RESPONSE_NAME_HEADER, RESPONSE_CODE_HEADER].includes(
            String(key).toLowerCase()
          )
      );
      item.request.header.push(
        {
          key: RESPONSE_NAME_HEADER,
          value: createMockResponseName(item.name),
          type: 'text',
        },
        {
          key: RESPONSE_CODE_HEADER,
          value: String(item.response?.[0]?.code || 200),
          type: 'text',
        }
      );
    }
  }
  visit(collection.item);
  return collection;
}

function addHeaderToRequests(collection, key, value) {
  function visit(items) {
    for (const item of items || []) {
      if (Array.isArray(item.item)) {
        visit(item.item);
      } else if (item.request?.method) {
        item.request.header = (item.request.header || []).filter(
          (header) => String(header.key).toLowerCase() !== key.toLowerCase()
        );
        item.request.header.push({ key, value, type: 'text' });
      }
    }
  }
  visit(collection.item);
}

function setCollectionVariable(collection, key, value) {
  const variables = collection.variable || [];
  const variable = variables.find((entry) => entry.key === key);
  if (variable) {
    variable.value = value;
  } else {
    collection.variable = [...variables, { key, value, type: 'string' }];
  }
}

function escapeRegex(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function routePattern(pathname) {
  const segments = pathname.split('/').map((segment) => {
    const decoded = decodeURIComponent(segment);
    return /^\{\{[^}]+\}\}$/.test(decoded) ? '[^/]+' : escapeRegex(decoded);
  });
  return `^${segments.join('/')}$`;
}

function getHelperResponseSelectors(collection) {
  const routes = new Map();
  for (const route of getMockRoutes(collection)) {
    const pattern = routePattern(route.path);
    const key = `${route.method}\u0000${pattern}`;
    const existing = routes.get(key);
    if (
      !existing ||
      (existing.code >= 400 && route.code >= 200 && route.code < 400)
    ) {
      routes.set(key, {
        method: route.method,
        pattern,
        selector: route.selector,
        code: route.code,
      });
    }
  }
  return [...routes.values()];
}

function addMockHelperSelectors(collection) {
  const hook = (collection.variable || []).find(
    ({ key }) => key === 'hook_sendTrelloRequest'
  );
  if (
    !hook ||
    !hook.value.includes('function hook_sendTrelloRequest(params) {')
  ) {
    return;
  }
  hook.value = hook.value.replace(
    'pm.sendRequest({ url: url, method: params.method },',
    [
      'pm.sendRequest({ url: url, method: params.method, header: (function hook_mockHeaders(requestParams) {',
      '  if (pm.variables.get("MOCK_MODE") !== "true") return [];',
      '  const routes = JSON.parse(pm.collectionVariables.get("mockResponseRoutes") || "[]");',
      '  const requestPath = decodeURIComponent(requestParams.path.split("?")[0]);',
      '  const route = routes.find(entry => entry.method === String(requestParams.method).toUpperCase() && new RegExp(entry.pattern).test(requestPath));',
      '  const headers = {};',
      '  if (route) {',
      '    headers["x-mock-response-name"] = route.selector;',
      '    headers["x-mock-response-code"] = String(route.code);',
      '  }',
      '  const apiKey = pm.variables.get("POSTMAN_MOCK_API_KEY");',
      '  if (apiKey) headers["x-api-key"] = apiKey;',
      '  return Object.entries(headers).map(([key, value]) => ({ key, value, type: "text" }));',
      '})(params) },',
    ].join('\n')
  );
}

module.exports = {
  addHeaderToRequests,
  addMockHeaders,
  addMockHelperSelectors,
  getHelperResponseSelectors,
  routePattern,
  setCollectionVariable,
};
