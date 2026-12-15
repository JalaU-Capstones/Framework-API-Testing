const ORIGINAL_SEND_REQUEST =
  'pm.sendRequest({ url: url, method: params.method },';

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
  const replacement = [
    'pm.sendRequest({ url: url, method: params.method, header: (function hook_mockHeaders(requestParams) {',
    '  const environment = pm.environment;',
    '  const mockMode = environment && environment.get("MOCK_MODE") || pm.variables.get("MOCK_MODE");',
    '  if (mockMode !== "true") return [];',
    '  const routes = JSON.parse(pm.collectionVariables.get("mockResponseRoutes") || "[]");',
    '  const requestPath = decodeURIComponent(requestParams.path.split("?")[0]);',
    '  const route = routes.find(entry => entry.method === String(requestParams.method).toUpperCase() && new RegExp(entry.pattern).test(requestPath));',
    '  const headers = {};',
    '  if (route) {',
    '    headers["x-mock-response-name"] = route.selector;',
    '    headers["x-mock-response-code"] = String(route.code);',
    '  }',
    '  const apiKey = environment && environment.get("POSTMAN_MOCK_API_KEY") || pm.variables.get("POSTMAN_MOCK_API_KEY");',
    '  if (apiKey) headers["x-api-key"] = apiKey;',
    '  return Object.entries(headers).map(([key, value]) => ({ key, value, type: "text" }));',
    '})(params) },',
  ].join(' ');
  hook.value = hook.value.replace(ORIGINAL_SEND_REQUEST, replacement);

  function updateEvents(items) {
    for (const item of items || []) {
      for (const event of item.event || []) {
        if (Array.isArray(event.script?.exec)) {
          event.script.exec = event.script.exec.map((line) =>
            typeof line === 'string'
              ? line.replace(ORIGINAL_SEND_REQUEST, replacement)
              : line
          );
        }
      }
      updateEvents(item.item);
    }
  }
  for (const event of collection.event || []) {
    if (Array.isArray(event.script?.exec)) {
      event.script.exec = event.script.exec.map((line) =>
        typeof line === 'string'
          ? line.replace(ORIGINAL_SEND_REQUEST, replacement)
          : line
      );
    }
  }
  updateEvents(collection.item);
}

module.exports = { addMockHelperSelectors };
