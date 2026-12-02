jest.mock('../../src/utils/logger', () => ({
  createTestLogEntry: jest.fn((entry) => entry),
  logTestEvent: jest.fn(),
}));

const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '../..');
const CLIENT_FILE = path.join('src', 'api', 'trelloClient.js');

function listJsFiles(directory) {
  return fs.readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const fullPath = path.join(directory, entry.name);
    if (entry.isDirectory()) return listJsFiles(fullPath);
    return entry.name.endsWith('.js') ? [fullPath] : [];
  });
}

describe('[type:unit][area:singleton][importance:high][suite:regression] Request manager Singleton', () => {
  it('Should create the Axios client once for all consumers', () => {
    jest.isolateModules(() => {
      const axios = require('axios');
      const createSpy = jest.spyOn(axios, 'create');
      const client = require('../../src/api/trelloClient');
      const hooks = require('../../src/hooks');
      const cardService = require('../../src/cards/cardService');

      expect(createSpy).toHaveBeenCalledTimes(1);
      expect(require('../../src/api/trelloClient')).toBe(client);
      expect(typeof hooks.createTestBoard).toBe('function');
      expect(typeof cardService.createCard).toBe('function');
      createSpy.mockRestore();
    });
  });

  it('Should route hook and service requests through the shared client', async () => {
    let requests;
    let post;
    jest.isolateModules(() => {
      const client = require('../../src/api/trelloClient');
      post = jest.spyOn(client, 'post').mockResolvedValue({
        status: 200,
        data: { id: 'card-1' },
      });
      const { createCard } = require('../../src/cards/cardService');
      const { createTestCard } = require('../../src/hooks');
      requests = [
        createCard({ name: 'Service', idList: 'list-1' }),
        createTestCard({ name: 'Hook', listId: 'list-1' }),
      ];
    });

    await Promise.all(requests);

    expect(post).toHaveBeenCalledTimes(2);
  });

  it('Should import axios only in the request manager module', () => {
    const files = [
      ...listJsFiles(path.join(ROOT, 'src')),
      ...listJsFiles(path.join(ROOT, 'tests', 'integration')),
    ];
    const offenders = files
      .filter((file) =>
        /require\(['"]axios['"]\)/.test(fs.readFileSync(file, 'utf8'))
      )
      .map((file) => path.relative(ROOT, file));

    expect(offenders).toEqual([CLIENT_FILE]);
  });
});

describe('[type:unit][area:singleton][importance:high][suite:regression] Request manager credentials', () => {
  const originalEnv = { ...process.env };
  let interceptor;

  beforeEach(() => {
    process.env.TRELLO_API_KEY = 'real-key';
    process.env.TRELLO_TOKEN = 'real-token';
    jest.isolateModules(() => {
      const client = require('../../src/api/trelloClient');
      interceptor = client.interceptors.request.handlers[0].fulfilled;
    });
  });

  afterEach(() => {
    process.env = { ...originalEnv };
  });

  it('Should add credentials when the request does not override them', () => {
    expect(interceptor({ params: { name: 'x' } }).params).toEqual({
      key: 'real-key',
      token: 'real-token',
      name: 'x',
    });
  });

  it('Should keep a key explicitly provided by the caller', () => {
    expect(interceptor({ params: { key: 'invalid' } }).params).toEqual({
      key: 'invalid',
      token: 'real-token',
    });
  });

  it('Should omit credentials when the request skips authentication', () => {
    expect(interceptor({ skipAuth: true, params: { a: 1 } }).params).toEqual({
      a: 1,
    });
  });
});
