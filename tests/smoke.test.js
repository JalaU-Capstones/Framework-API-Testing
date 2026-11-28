const environmentKeys = [
  'TRELLO_BASE_URL',
  'TRELLO_API_KEY',
  'TRELLO_TOKEN',
  'TRELLO_WORKSPACE_ID',
];
const originalEnvironment = Object.fromEntries(
  environmentKeys.map((key) => [key, process.env[key]])
);

function loadClientWithEnvironment(overrides = {}) {
  for (const key of environmentKeys) {
    process.env[key] = overrides[key] || '';
  }

  let client;
  jest.isolateModules(() => {
    client = require('../src/api/trelloClient');
  });

  for (const key of environmentKeys) {
    if (originalEnvironment[key] === undefined) {
      delete process.env[key];
    } else {
      process.env[key] = originalEnvironment[key];
    }
  }

  return client;
}

function loadWorkspaceIdWithEnvironment(overrides = {}) {
  for (const key of environmentKeys) {
    process.env[key] = overrides[key] || '';
  }

  let workspaceId;
  jest.isolateModules(() => {
    workspaceId = require('../src/config/configuration').trelloWorkspaceId;
  });

  for (const key of environmentKeys) {
    if (originalEnvironment[key] === undefined) {
      delete process.env[key];
    } else {
      process.env[key] = originalEnvironment[key];
    }
  }

  return workspaceId;
}

describe('[type:unit][area:api][importance:critical][suite:smoke] Trello API client setup', () => {
  it('uses the default base URL when no URL is configured', () => {
    const trelloClient = loadClientWithEnvironment();

    expect(trelloClient.defaults.baseURL).toBe('https://api.trello.com/1');
    expect(trelloClient.interceptors.request.handlers).toHaveLength(1);
  });

  it('uses a configured base URL', () => {
    const trelloClient = loadClientWithEnvironment({
      TRELLO_BASE_URL: 'https://trello.example.test/1',
    });

    expect(trelloClient.defaults.baseURL).toBe('https://trello.example.test/1');
  });

  it('uses a configured Trello workspace ID', () => {
    expect(
      loadWorkspaceIdWithEnvironment({
        TRELLO_WORKSPACE_ID: 'workspace-123',
      })
    ).toBe('workspace-123');
  });

  it('treats a whitespace-only Trello workspace ID as missing', () => {
    expect(
      loadWorkspaceIdWithEnvironment({
        TRELLO_WORKSPACE_ID: '   ',
      })
    ).toBe('');
  });

  it('adds Trello credentials to request query parameters without mutating input', () => {
    const trelloClient = loadClientWithEnvironment();
    const requestInterceptor =
      trelloClient.interceptors.request.handlers[0].fulfilled;
    const params = { member: 'me' };

    process.env.TRELLO_API_KEY = 'test-api-key';
    process.env.TRELLO_TOKEN = 'test-api-token';

    expect(requestInterceptor({ params }).params).toEqual({
      member: 'me',
      key: 'test-api-key',
      token: 'test-api-token',
    });
    expect(params).toEqual({ member: 'me' });
  });

  it('leaves auth parameters absent when credentials are not configured', () => {
    const trelloClient = loadClientWithEnvironment();
    const requestInterceptor =
      trelloClient.interceptors.request.handlers[0].fulfilled;
    delete process.env.TRELLO_API_KEY;
    delete process.env.TRELLO_TOKEN;

    expect(requestInterceptor({ params: { member: 'me' } }).params).toEqual({
      member: 'me',
    });
  });

  afterEach(() => {
    for (const key of environmentKeys) {
      if (originalEnvironment[key] === undefined) {
        delete process.env[key];
      } else {
        process.env[key] = originalEnvironment[key];
      }
    }
  });
});
