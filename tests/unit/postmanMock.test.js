const {
  createMockResponseName,
} = require('../../scripts/postmanResponseExample');
const { sanitizeBody } = require('../../scripts/postmanSanitizer');
const {
  configureMockCollection,
} = require('../../scripts/postmanMockAssertions');
const {
  getMockRoutes,
  selectMockExample,
} = require('../../scripts/postmanMockServer');

describe('Postman mock utilities', () => {
  test('sanitizes IDs and credential/profile fields in example bodies', () => {
    const sanitized = sanitizeBody({
      id: '0123456789abcdef01234567',
      idBoard: '0123456789abcdef01234567',
      idMembers: ['abcdef0123456789abcdef01', '1234567890abcdef12345678'],
      apiToken: 'live-token',
      aaId: '712020:83428df7-be20-4a98-9166-b8860dc9e9b4',
      initials: 'AB',
      gravatarHash: 'dd20a7e20b4b763e8858225cdd3d8940',
      url: 'https://trello.com/u/account-name',
      shortUrl: 'https://trello.com/b/real-short-link',
      member: { username: 'account-name', email: 'person@example.com' },
    });

    expect(sanitized.id).toBe('mock-id-1');
    expect(sanitized.idBoard).toBe('mock-id-1');
    expect(sanitized.idMembers).toEqual(['mock-id-2', 'mock-id-3']);
    expect(sanitized.url).toBe('https://trello.com/u/[REDACTED]');
    expect(sanitized.shortUrl).toBe('https://trello.com/b/[REDACTED]');
    expect(JSON.stringify(sanitized)).not.toMatch(
      /0123456789abcdef01234567|abcdef0123456789abcdef01|1234567890abcdef12345678|live-token|account-name|person@example\.com|83428df7-be20-4a98-9166-b8860dc9e9b4|dd20a7e20b4b763e8858225cdd3d8940/
    );
  });

  test('configures deterministic requests and selects saved examples', () => {
    const collection = {
      variable: [
        { key: 'baseUrl', value: 'https://api.trello.com/1' },
        {
          key: 'hook_sendTrelloRequest',
          value:
            'function hook_sendTrelloRequest(params) { return pm.sendRequest({ url: url, method: params.method }, callback); }',
        },
      ],
      item: [
        {
          name: 'GET board',
          request: {
            method: 'GET',
            header: [],
            url: { raw: '{{baseUrl}}/boards/{{boardId}}' },
          },
          response: [
            {
              name: 'Mock example',
              code: 200,
              header: [{ key: 'Content-Type', value: 'application/json' }],
              body: '{"id":"mock-board"}',
            },
          ],
          event: [
            {
              listen: 'prerequest',
              script: { exec: ['const suffix = Date.now();'] },
            },
            {
              listen: 'test',
              script: { exec: ['pm.test("live assertion", () => {});'] },
            },
          ],
        },
      ],
    };

    configureMockCollection(collection, 'http://127.0.0.1:4500');
    const item = collection.item[0];
    const selector = item.request.header.find(
      ({ key }) => key === 'x-mock-response-name'
    ).value;
    const routes = getMockRoutes(collection);
    const helperRoutes = JSON.parse(collection.variable[2].value);

    expect(collection.variable[0].value).toBe('http://127.0.0.1:4500');
    expect(item.event[0].script.exec).toEqual(['const suffix = "mock";']);
    expect(item.event[1].script.exec.join('\n')).toContain(
      'Mock response status matches the saved example'
    );
    expect(collection.variable[1].value).toContain(
      'header: (function hook_mockHeaders'
    );
    expect(helperRoutes).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          method: 'GET',
          pattern: '^/boards/[^/]+$',
        }),
      ])
    );
    expect(
      selectMockExample(routes, 'GET', '/boards/mock-board', selector)
    ).toEqual(item.response[0]);
    expect(selector).toBe(createMockResponseName('GET board'));
  });
});
