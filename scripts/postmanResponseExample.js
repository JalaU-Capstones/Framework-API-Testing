const { createHash } = require('node:crypto');
const {
  sanitizeBody,
  sanitizeRequest,
  sanitizeText,
} = require('./postmanSanitizer');

function createMockResponseName(itemName) {
  const slug = itemName
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 48);
  const suffix = createHash('sha256')
    .update(itemName)
    .digest('hex')
    .slice(0, 8);
  return `${slug || 'request'}-${suffix}`;
}

function createExample(item, response, secrets) {
  let body;
  let previewLanguage = 'text';
  let parsedBody;
  try {
    parsedBody = JSON.parse(response.body);
  } catch {
    body = sanitizeText(response.body, secrets).replace(
      /\b[a-f\d]{24}\b/gi,
      '[REDACTED_ID]'
    );
  }
  if (parsedBody !== undefined) {
    body = JSON.stringify(sanitizeBody(parsedBody), null, 2);
    previewLanguage = 'json';
  }
  return {
    name: createMockResponseName(item.name),
    originalRequest: sanitizeRequest(item.request, secrets),
    status: response.statusText,
    code: response.status,
    header: [...response.headers].map(([key, value]) => ({
      key,
      value: /authorization|cookie|token|api[-_]?key/i.test(key)
        ? '[REDACTED]'
        : sanitizeText(value, secrets).replace(
            /\b[a-f\d]{24}\b/gi,
            '[REDACTED_ID]'
          ),
    })),
    cookie: [],
    body,
    _postman_previewlanguage: previewLanguage,
  };
}

module.exports = {
  createExample,
  createMockResponseName,
};
