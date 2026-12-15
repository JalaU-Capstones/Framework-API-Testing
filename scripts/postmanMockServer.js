const http = require('node:http');
const { URL } = require('node:url');
const { createMockResponseName } = require('./postmanResponseExample');

const RESPONSE_NAME_HEADER = 'x-mock-response-name';

function getRawUrl(url) {
  if (typeof url === 'string') {
    return url;
  }
  return url?.raw || '';
}

function normalizePath(rawUrl) {
  const resolvedUrl = rawUrl.replace(/{{baseUrl}}/g, 'http://mock.local');
  const pathname = new URL(resolvedUrl, 'http://mock.local').pathname;
  return pathname.replace(/^\/1(?=\/|$)/, '') || '/';
}

function pathMatches(template, pathname) {
  const templateParts = template.split('/');
  const pathParts = pathname.split('/');
  return (
    templateParts.length === pathParts.length &&
    templateParts.every((part, index) => {
      const decodedTemplate = decodeURIComponent(part);
      return (
        /^\{\{[^}]+\}\}$/.test(decodedTemplate) ||
        decodedTemplate === decodeURIComponent(pathParts[index])
      );
    })
  );
}

function getMockRoutes(collection) {
  const routes = [];
  function visit(items) {
    for (const item of items || []) {
      if (Array.isArray(item.item)) {
        visit(item.item);
        continue;
      }
      if (!item.request?.method) {
        continue;
      }
      for (const example of item.response || []) {
        const request = example.originalRequest || item.request;
        const rawUrl = getRawUrl(request.url) || getRawUrl(item.request.url);
        if (!rawUrl) {
          continue;
        }
        const itemExample =
          example.name === 'Mock example' ||
          example.name === createMockResponseName(item.name);
        routes.push({
          method: (request.method || item.request.method).toUpperCase(),
          path: normalizePath(rawUrl),
          name: itemExample ? item.name : example.name,
          selector: itemExample
            ? createMockResponseName(item.name)
            : createMockResponseName(example.name),
          code: Number(example.code),
          example,
        });
      }
    }
  }
  visit(collection.item);
  return routes;
}

function selectMockExample(routes, method, pathname, name) {
  const candidates = routes.filter(
    (route) =>
      route.method === method.toUpperCase() && pathMatches(route.path, pathname)
  );
  const selected = name
    ? candidates.find((route) => route.selector === name || route.name === name)
    : undefined;
  if (selected) {
    return selected.example;
  }
  return (
    candidates.find((route) => route.code >= 200 && route.code < 300)
      ?.example || candidates[0]?.example
  );
}

function writeExample(response, example) {
  const headers = {};
  for (const { key, value } of example.header || []) {
    if (!/^(?:connection|content-length|transfer-encoding)$/i.test(key)) {
      headers[key] = value;
    }
  }
  if (
    !Object.keys(headers).some((key) => key.toLowerCase() === 'content-type')
  ) {
    headers['content-type'] = 'application/json; charset=utf-8';
  }
  response.writeHead(Number(example.code) || 200, headers);
  response.end(example.body || '');
}

function createExampleMockServer(collection) {
  const routes = getMockRoutes(collection);
  return http.createServer((request, response) => {
    request.resume();
    const requestUrl = new URL(request.url, 'http://127.0.0.1');
    const pathname = requestUrl.pathname.replace(/^\/1(?=\/|$)/, '') || '/';
    const example = selectMockExample(
      routes,
      request.method,
      pathname,
      request.headers[RESPONSE_NAME_HEADER]
    );
    if (process.env.MOCK_DEBUG === 'true') {
      process.stderr.write(
        `Mock ${request.method} ${pathname} -> ${example?.code || 404}\n`
      );
    }
    if (!example) {
      response.writeHead(404, { 'content-type': 'application/json' });
      response.end('{"error":"Mock example not found"}');
      return;
    }
    writeExample(response, example);
  });
}

module.exports = {
  createExampleMockServer,
  getMockRoutes,
  normalizePath,
  pathMatches,
  selectMockExample,
};
