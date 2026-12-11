jest.mock('dotenv', () => ({ config: jest.fn() }));

const KEYS = [
  'TRELLO_BASE_URL',
  'TRELLO_API_KEY',
  'TRELLO_TOKEN',
  'TRELLO_WORKSPACE_ID',
];
const saved = Object.fromEntries(KEYS.map((key) => [key, process.env[key]]));

function load(modulePath, env = {}) {
  KEYS.forEach((key) => {
    process.env[key] = env[key] ?? '';
  });
  let loaded;
  jest.isolateModules(() => {
    loaded = require(modulePath);
  });
  return loaded;
}
const loadClient = (env) => load('../src/api/trelloClient', env);
const loadWorkspaceId = (env) =>
  load('../src/config/configuration', env).trelloWorkspaceId;

afterEach(() => {
  KEYS.forEach((key) => {
    if (saved[key] === undefined) {
      delete process.env[key];
    } else {
      process.env[key] = saved[key];
    }
  });
});

describe('[type:unit][area:api][importance:critical][suite:smoke] Trello API client setup', () => {
  it('uses the default base URL when no URL is configured', () => {
    const client = loadClient();

    expect(client.defaults.baseURL).toBe('https://api.trello.com/1');
    expect(client.interceptors.request.handlers.length).toBeGreaterThanOrEqual(
      1
    );
  });

  it('uses a configured base URL', () => {
    const client = loadClient({ TRELLO_BASE_URL: 'https://trello.test/1' });

    expect(client.defaults.baseURL).toBe('https://trello.test/1');
  });

  it('uses a configured Trello workspace ID', () => {
    expect(loadWorkspaceId({ TRELLO_WORKSPACE_ID: 'workspace-123' })).toBe(
      'workspace-123'
    );
  });

  it('treats a whitespace-only Trello workspace ID as missing', () => {
    expect(loadWorkspaceId({ TRELLO_WORKSPACE_ID: '   ' })).toBe('');
  });

  it('adds Trello credentials to request query parameters without mutating input', () => {
    const client = loadClient();
    const interceptor = client.interceptors.request.handlers[0].fulfilled;
    const params = { member: 'me' };
    process.env.TRELLO_API_KEY = 'test-api-key';
    process.env.TRELLO_TOKEN = 'test-api-token';

    expect(interceptor({ params }).params).toEqual({
      member: 'me',
      key: 'test-api-key',
      token: 'test-api-token',
    });
    expect(params).toEqual({ member: 'me' });
  });

  it('leaves auth parameters absent when credentials are not configured', () => {
    const client = loadClient();
    const interceptor = client.interceptors.request.handlers[0].fulfilled;

    expect(interceptor({ params: { member: 'me' } }).params).toEqual({
      member: 'me',
    });
  });
});
