const trelloClient = require('../src/api/trelloClient');
const originalApiKey = process.env.TRELLO_API_KEY;
const originalToken = process.env.TRELLO_TOKEN;

afterEach(() => {
  if (originalApiKey === undefined) {
    delete process.env.TRELLO_API_KEY;
  } else {
    process.env.TRELLO_API_KEY = originalApiKey;
  }

  if (originalToken === undefined) {
    delete process.env.TRELLO_TOKEN;
  } else {
    process.env.TRELLO_TOKEN = originalToken;
  }
});

describe('Trello API client setup', () => {
  it('creates an Axios client with the configured or default base URL', () => {
    expect(trelloClient.defaults.baseURL).toBe(
      process.env.TRELLO_BASE_URL || 'https://api.trello.com/1'
    );
    expect(trelloClient.interceptors.request.handlers).toHaveLength(1);
  });

  it('adds Trello credentials to request query parameters', () => {
    const requestInterceptor =
      trelloClient.interceptors.request.handlers[0].fulfilled;

    process.env.TRELLO_API_KEY = 'test-api-key';
    process.env.TRELLO_TOKEN = 'test-api-token';

    expect(requestInterceptor({ params: { member: 'me' } }).params).toEqual({
      member: 'me',
      key: 'test-api-key',
      token: 'test-api-token',
    });

    delete process.env.TRELLO_API_KEY;
    delete process.env.TRELLO_TOKEN;
  });
});
