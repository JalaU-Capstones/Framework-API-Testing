const crypto = require('node:crypto');
const { sanitizeText } = require('./postmanSanitizer');

function createMockEnvironment(mockUrl, apiKey) {
  const values = {
    baseUrl: mockUrl,
    apiKey: 'mock-key',
    apiToken: 'mock-token',
    key: 'mock-key',
    token: 'mock-token',
    TRELLO_API_KEY: 'mock-key',
    TRELLO_TOKEN: 'mock-token',
    TRELLO_WORKSPACE_ID: 'mock-workspace',
    workspaceId: 'mock-workspace',
    idOrganization: 'mock-workspace',
    MOCK_MODE: 'true',
    POSTMAN_MOCK_API_KEY: apiKey,
  };
  return {
    id: crypto.randomUUID(),
    name: 'Hosted Postman Mock Test',
    values: Object.entries(values).map(([key, value]) => ({
      key,
      value,
      type: /key|token/i.test(key) ? 'secret' : 'default',
      enabled: true,
    })),
    _postman_variable_scope: 'environment',
    _postman_exported_at: new Date().toISOString(),
    _postman_exported_using: 'Postman/1.0',
  };
}

function summarizeOutput(output, apiKey, exitCode) {
  const sanitized = sanitizeText(output, [apiKey]);
  if (exitCode !== 0) {
    return sanitized.trim();
  }
  const lines = sanitized.split(/\r?\n/);
  const summaryLines = lines.filter((line) =>
    /^\|\s*(?:requests|assertions)\s*\|/i.test(line)
  );
  return summaryLines.length > 0 ? summaryLines.join('\n') : sanitized.trim();
}

module.exports = { createMockEnvironment, summarizeOutput };
