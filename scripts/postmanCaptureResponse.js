const { resolveVariables } = require('./postmanCaptureUtils');
const { createExample } = require('./postmanResponseExample');

const MAX_RESPONSE_SIZE = 2 * 1024 * 1024;

function getRequestUrl(url) {
  if (typeof url === 'string') {
    return url;
  }
  if (typeof url?.toString === 'function') {
    const value = url.toString();
    if (value && value !== '[object Object]') {
      return value;
    }
  }
  return url?.raw || '';
}

function findHelperItem(request, helperItems, variables) {
  if (!request?.method) {
    return undefined;
  }
  const rawUrl = getRequestUrl(request.url);
  if (!rawUrl) {
    return undefined;
  }
  let actualPath;
  try {
    actualPath = new URL(rawUrl, variables.baseUrl).pathname;
  } catch {
    return undefined;
  }
  return helperItems.find((item) => {
    if (item.request.method.toUpperCase() !== request.method.toUpperCase()) {
      return false;
    }
    try {
      const helperUrl = resolveVariables(item.request.url.raw, variables);
      return new URL(helperUrl).pathname === actualPath;
    } catch {
      return false;
    }
  });
}

function responseHeaders(headers) {
  return headers.all().map(({ key, value }) => [key, value]);
}

function upsertHeader(headers, key, value) {
  const existing = headers.find(
    (header) => String(header.key).toLowerCase() === key.toLowerCase()
  );
  if (existing) {
    existing.value = String(value);
  } else {
    headers.push({ key, value: String(value), type: 'text' });
  }
}

function captureResponse(item, response, secrets, workspaceId) {
  const body = response.stream.toString();
  if (Buffer.byteLength(body, 'utf8') > MAX_RESPONSE_SIZE) {
    throw new Error('Captured response exceeds the 2 MiB size limit.');
  }
  const example = createExample(
    item,
    {
      status: response.code,
      statusText: response.status,
      headers: responseHeaders(response.headers),
      body,
    },
    secrets
  );
  if (item.name === 'Mock support: member organizations') {
    const organizations = JSON.parse(body);
    const sanitizedOrganizations = JSON.parse(example.body);
    const workspaceIndex = organizations.findIndex(
      (organization) => organization?.id === workspaceId
    );
    if (workspaceIndex >= 0 && sanitizedOrganizations[workspaceIndex]) {
      sanitizedOrganizations[workspaceIndex].id = 'mock-workspace';
      example.body = JSON.stringify(sanitizedOrganizations, null, 2);
    }
  }
  const headers = [
    { key: 'x-mock-response-name', value: example.name },
    { key: 'x-mock-response-code', value: response.code },
  ];
  item.request.header ||= [];
  example.originalRequest.header ||= [];
  for (const { key, value } of headers) {
    upsertHeader(item.request.header, key, value);
    upsertHeader(example.originalRequest.header, key, value);
  }
  const existing = Array.isArray(item.response) ? item.response : [];
  item.response = existing.filter(
    (entry) => entry.name !== example.name && entry.name !== 'Mock example'
  );
  item.response.push(example);
}

module.exports = { captureResponse, findHelperItem };
