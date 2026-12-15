const { EventEmitter } = require('node:events');
jest.mock('newman', () => ({ run: jest.fn() }));
const newman = require('newman');
const {
  captureCollectionResponses,
} = require('../../scripts/postmanCollectionRunner');

const cleanupAssertions = [
  'Generated fixtures are fully cleaned and workspace boards are unchanged',
  'No Trello workspaces were created',
];

function emitCaptureRun(callback, liveRequest, helperRequests) {
  const runner = new EventEmitter();
  queueMicrotask(() => {
    const emitResponse = (item, request, body) => {
      runner.emit('request', null, {
        cursor: { ref: item.name },
        item: { name: item.name },
        request,
        response: {
          code: 200,
          status: 'OK',
          stream: Buffer.from(JSON.stringify(body)),
          headers: {
            all: () => [{ key: 'content-type', value: 'application/json' }],
          },
        },
      });
    };
    emitResponse(liveRequest, { method: 'GET' }, {});
    for (const helperRequest of helperRequests) {
      emitResponse(
        { name: 'Internal hook request' },
        { method: 'GET', url: helperRequest.url },
        helperRequest.body
      );
    }
    callback(null, {
      run: {
        failures: [],
        stats: {
          requests: { total: helperRequests.length + 1 },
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

describe('Postman capture support routes', () => {
  test('captures hook responses without separate live requests', async () => {
    const supportItems = [
      {
        name: 'Mock support: workspace boards',
        request: {
          method: 'GET',
          url: {
            raw: '{{baseUrl}}/organizations/{{TRELLO_WORKSPACE_ID}}/boards?key={{apiKey}}',
          },
        },
        response: [],
      },
      {
        name: 'Mock support: member organizations',
        request: {
          method: 'GET',
          url: {
            raw: '{{baseUrl}}/members/me/organizations?key={{apiKey}}',
          },
        },
        response: [],
      },
    ];
    const liveRequest = {
      name: 'GET fixture',
      request: {
        method: 'GET',
        url: { raw: 'https://api.trello.com/1/boards' },
      },
      response: [],
    };
    const collection = {
      variable: [],
      item: [{ name: 'Mock support', item: supportItems }, liveRequest],
    };
    const helperRequests = [
      {
        url: 'https://api.trello.com/1/organizations/test-workspace/boards?key=test-key',
        body: [{ id: '0123456789abcdef01234567' }],
      },
      {
        url: 'https://api.trello.com/1/members/me/organizations?key=test-key',
        body: [{ id: 'test-workspace' }],
      },
    ];
    newman.run.mockImplementation((options, callback) => {
      expect(options.collection.item).not.toContainEqual(
        expect.objectContaining({ name: 'Mock support' })
      );
      return emitCaptureRun(callback, liveRequest, helperRequests);
    });

    const result = await captureCollectionResponses(collection, {
      TRELLO_API_KEY: 'test-key',
      TRELLO_TOKEN: 'test-token',
      TRELLO_WORKSPACE_ID: 'test-workspace',
      TRELLO_BASE_URL: 'https://api.trello.com/1',
    });

    expect(result).toMatchObject({
      capturedCount: 3,
      requestCount: 3,
      failureCount: 0,
      failedAssertionCount: 0,
    });
    expect(supportItems.map(({ response }) => response[0].code)).toEqual([
      200, 200,
    ]);
    expect(supportItems[0].response[0].body).toContain('mock-id-1');
    expect(supportItems[1].response[0].body).toContain('mock-workspace');
  });
});
