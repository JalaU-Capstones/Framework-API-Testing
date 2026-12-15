const { EventEmitter } = require('node:events');
jest.mock('newman', () => ({ run: jest.fn() }));
const newman = require('newman');
const {
  buildVariableMap,
  getRequestItems,
  resolveVariables,
  validateCaptureEnvironment,
} = require('../../scripts/postmanCaptureUtils');
const {
  createExample,
  createMockResponseName,
} = require('../../scripts/postmanResponseExample');
const {
  captureCollectionResponses,
} = require('../../scripts/postmanCollectionRunner');

const cleanupAssertions = [
  'Generated fixtures are fully cleaned and workspace boards are unchanged',
  'No Trello workspaces were created',
];

function emitSuccessfulRun(callback, requests) {
  const runner = new EventEmitter();
  queueMicrotask(() => {
    runner.emit('request', null, {
      cursor: { ref: 'helper-request' },
      item: { name: 'Internal hook request' },
      request: { method: 'GET' },
      response: { code: 200 },
    });
    for (const { item, method, code, body } of requests) {
      runner.emit('request', null, {
        cursor: { ref: item.name },
        item: { name: item.name },
        request: { method },
        response: {
          code,
          status: 'OK',
          stream: Buffer.from(JSON.stringify(body)),
          headers: {
            all: () => [{ key: 'content-type', value: 'application/json' }],
          },
        },
      });
    }
    callback(null, {
      run: {
        failures: [],
        stats: {
          requests: { total: requests.length },
          assertions: { total: cleanupAssertions.length, failed: 0 },
        },
        executions: [
          {
            item: { name: 'Cleanup: Remove generated fixtures' },
            assertions: cleanupAssertions.map((assertion) => ({ assertion })),
          },
        ],
      },
    });
  });
  return runner;
}

describe('Postman capture utilities', () => {
  test('uses environment credentials without overriding fixture IDs', () => {
    const variables = buildVariableMap(
      {
        variable: [
          { key: 'apiKey', value: 'placeholder' },
          { key: 'cardId', value: 'collection-fixture' },
        ],
      },
      {
        TRELLO_API_KEY: 'test-key',
        TRELLO_TOKEN: 'test-token',
        TRELLO_WORKSPACE_ID: 'test-workspace',
        POSTMAN_CARDID: 'untrusted-card',
      }
    );

    expect(variables.apiKey).toBe('test-key');
    expect(variables.cardId).toBe('collection-fixture');
    expect(
      resolveVariables('{{apiKey}}/{{cardId}}/{{missing}}', variables)
    ).toBe('test-key/collection-fixture/{{missing}}');
  });

  test('rejects missing and example placeholder credentials before capture', () => {
    expect(() =>
      validateCaptureEnvironment({
        TRELLO_API_KEY: 'your_api_key_here',
        TRELLO_TOKEN: 'your_api_token_here',
        TRELLO_WORKSPACE_ID: 'your_non_empty_workspace_id_here',
      })
    ).toThrow('Missing or placeholder environment variables');
  });

  test('collects every request method in nested folders', () => {
    const requests = getRequestItems([
      {
        name: 'folder',
        item: [
          ...['GET', 'POST', 'PUT', 'PATCH', 'DELETE'].map((method) => ({
            name: method,
            request: { method },
          })),
        ],
      },
    ]);

    expect(requests.map(({ request }) => request.method)).toEqual([
      'GET',
      'POST',
      'PUT',
      'PATCH',
      'DELETE',
    ]);
  });

  test('creates an example without preserving secrets in request or response', () => {
    const example = createExample(
      {
        name: 'GET fixture',
        request: {
          method: 'GET',
          header: [{ key: 'Authorization', value: 'Bearer live-token' }],
          url: {
            raw: 'https://api.trello.com/1/cards?key={{apiKey}}',
            query: [
              { key: 'key', value: '{{apiKey}}' },
              { key: 'token', value: '{{apiToken}}' },
              { key: 'key', value: 'literal-credential' },
            ],
          },
        },
      },
      {
        status: 200,
        statusText: 'OK',
        headers: [
          ['authorization', 'Bearer live-token'],
          ['atl-traceid', '0123456789abcdef0123456789abcdef'],
          ['atl-request-id', '01234567-89ab-cdef-0123-456789abcdef'],
        ],
        body: JSON.stringify({
          id: '0123456789abcdef01234567',
          token: 'live-token',
        }),
      },
      ['live-token']
    );

    expect(example.code).toBe(200);
    expect(example._postman_previewlanguage).toBe('json');
    expect(example.body).toContain('mock-id-1');
    expect(JSON.stringify(example)).not.toContain('live-token');
    expect(example.header[0].value).toBe('[REDACTED]');
    expect(example.header[1].value).toBe('[REDACTED_ID]');
    expect(example.header[2].value).toBe('[REDACTED_ID]');
    expect(example.originalRequest.url.query[0]).toEqual({
      key: 'key',
      value: '{{apiKey}}',
    });
    expect(example.originalRequest.url.query[2]).toEqual({
      key: 'key',
      value: '[REDACTED]',
    });
    expect(example.originalRequest.header[0]).toEqual({
      key: 'Authorization',
      value: '[REDACTED]',
    });
    expect(example.name).toBe(createMockResponseName('GET fixture'));
  });

  test('captures all methods and preserves unrelated examples after cleanup', async () => {
    const requests = ['GET', 'POST', 'PUT', 'PATCH', 'DELETE'].map(
      (method) => ({
        name: `${method} fixture`,
        request: {
          method,
          url: { raw: `https://api.trello.com/1/${method.toLowerCase()}` },
        },
        response: [{ name: 'Existing example', code: 404 }],
      })
    );
    const events = requests.map((item, index) => ({
      item,
      method: item.request.method,
      code: 200 + index,
      body: { id: '0123456789abcdef01234567' },
    }));
    newman.run.mockImplementation((...args) =>
      emitSuccessfulRun(args[1], events)
    );

    const result = await captureCollectionResponses(
      { item: requests },
      {
        TRELLO_API_KEY: 'test-key',
        TRELLO_TOKEN: 'test-token',
        TRELLO_WORKSPACE_ID: 'test-workspace',
        TRELLO_BASE_URL: 'https://api.trello.com/1',
      }
    );

    expect(result.capturedCount).toBe(5);
    requests.forEach((item, index) => {
      expect(item.response).toHaveLength(2);
      expect(item.response[0]).toEqual({
        name: 'Existing example',
        code: 404,
      });
      expect(item.response[1]).toEqual(
        expect.objectContaining({
          code: 200 + index,
          name: createMockResponseName(
            `${['GET', 'POST', 'PUT', 'PATCH', 'DELETE'][index]} fixture`
          ),
        })
      );
      expect(
        item.request.header.find(({ key }) => key === 'x-mock-response-code')
          .value
      ).toBe(String(200 + index));
    });
    expect(JSON.stringify(requests)).not.toContain('0123456789abcdef01234567');
    expect(newman.run).toHaveBeenCalledWith(
      expect.objectContaining({
        reporters: [],
        abortOnError: false,
        abortOnFailure: false,
      }),
      expect.any(Function)
    );
  });
});
