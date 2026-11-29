jest.mock('../../src/config/configuration', () => ({
  trelloBaseUrl: 'https://trello.test/1',
  trelloApiKey: 'test-api-key',
  trelloToken: 'test-api-token',
}));

const configuration = require('../../src/config/configuration');
const trelloClient = require('../../src/api/trelloClient');

let calls;

// Replaces only the network layer; interceptors, URL building and status
// handling still run. A thrown outcome simulates a network-level failure.
function respondWith(handler) {
  calls = [];
  trelloClient.defaults.adapter = async (config) => {
    calls.push(config);
    const outcome = await handler(config);
    if (outcome instanceof Error) {
      throw outcome;
    }
    const response = {
      status: outcome.status,
      statusText: '',
      headers: { 'content-type': 'application/json' },
      data: outcome.data,
      config,
      request: {},
    };
    if (config.validateStatus(response.status)) {
      return response;
    }
    throw Object.assign(
      new Error(`Request failed with status code ${response.status}`),
      { isAxiosError: true, config, response }
    );
  };
}

const sentUrl = () => new URL(trelloClient.getUri(calls[0]));
const ok =
  (data = '{}') =>
  () => ({ status: 200, data });

beforeEach(() => {
  configuration.trelloApiKey = 'test-api-key';
  configuration.trelloToken = 'test-api-token';
});

describe('[type:unit][area:api][importance:critical][suite:regression] Trello client success', () => {
  it.each([
    [200, { id: 'card-1' }],
    [201, { id: 'board-1' }],
  ])(
    'Should resolve status %i with the parsed body when the request succeeds',
    async (status, body) => {
      respondWith(() => ({ status, data: JSON.stringify(body) }));

      const response = await trelloClient.get('/cards/card-1');

      expect(response.status).toBe(status);
      expect(response.data).toEqual(body);
    }
  );

  it('Should build the URL from base URL, path and query when a request is sent', async () => {
    respondWith(ok());

    await trelloClient.get('/boards/b1/lists', { params: { filter: 'open' } });

    const url = sentUrl();
    expect(url.origin + url.pathname).toBe(
      'https://trello.test/1/boards/b1/lists'
    );
    expect(Object.fromEntries(url.searchParams)).toEqual({
      filter: 'open',
      key: 'test-api-key',
      token: 'test-api-token',
    });
  });

  it('Should resolve an empty body when the API answers 204', async () => {
    respondWith(() => ({ status: 204, data: '' }));

    const response = await trelloClient.delete('/cards/card-1');

    expect(response).toMatchObject({ status: 204, data: '' });
  });
});

describe('[type:unit][area:api][importance:critical][suite:regression] Trello client authentication', () => {
  it('Should not mutate the caller params when credentials are added', async () => {
    respondWith(ok());
    const params = { name: 'QA' };

    await trelloClient.get('/cards', { params });

    expect(params).toEqual({ name: 'QA' });
  });

  it('Should keep a key provided by the caller when the request overrides it', async () => {
    respondWith(ok());

    await trelloClient.get('/cards', { params: { key: 'caller-key' } });

    expect(sentUrl().searchParams.get('key')).toBe('caller-key');
    expect(sentUrl().searchParams.get('token')).toBe('test-api-token');
  });

  it('Should omit every credential when the request skips authentication', async () => {
    respondWith(ok());

    await trelloClient.get('/boards/b1', { skipAuth: true });

    expect([...sentUrl().searchParams.keys()]).toEqual([]);
  });

  it('Should omit empty credentials when none are configured', async () => {
    configuration.trelloApiKey = '';
    configuration.trelloToken = '';
    respondWith(ok());

    await trelloClient.get('/boards/b1');

    expect([...sentUrl().searchParams.keys()]).toEqual([]);
  });

  it('Should read credentials per request when configuration changes between calls', async () => {
    respondWith(ok());
    await trelloClient.get('/a');
    configuration.trelloToken = 'rotated-token';
    await trelloClient.get('/b');

    expect(
      new URL(trelloClient.getUri(calls[1])).searchParams.get('token')
    ).toBe('rotated-token');
  });
});

describe('[type:unit][area:api][importance:critical][suite:regression][suite:negative] Trello client errors', () => {
  it.each([400, 401, 403, 404, 429, 500])(
    'Should reject with the HTTP status and body when the API answers %i',
    async (status) => {
      respondWith(() => ({ status, data: 'error text' }));

      await expect(trelloClient.get('/cards/x')).rejects.toMatchObject({
        response: { status, data: 'error text' },
      });
    }
  );

  it.each([400, 401, 403, 404, 429, 500])(
    'Should resolve status %i when the caller accepts any status',
    async (status) => {
      respondWith(() => ({ status, data: 'error text' }));

      const response = await trelloClient.get('/cards/x', {
        validateStatus: () => true,
      });

      expect(response).toMatchObject({ status, data: 'error text' });
    }
  );

  it.each([
    ['network error', { code: 'ECONNRESET', message: 'socket hang up' }],
    [
      'timeout',
      { code: 'ECONNABORTED', message: 'timeout of 1000ms exceeded' },
    ],
  ])(
    'Should propagate the original error when there is a %s',
    async (fields) => {
      const error = Object.assign(new Error(fields.message), {
        code: fields.code,
      });
      respondWith(() => error);

      await expect(trelloClient.get('/cards/x')).rejects.toBe(error);
    }
  );

  it('Should return the raw text when the success body is malformed JSON', async () => {
    respondWith(() => ({ status: 200, data: '{"broken' }));

    const response = await trelloClient.get('/cards/x');

    expect(response.data).toBe('{"broken');
  });
});

describe('[type:unit][area:api][importance:high][suite:regression] Trello client limits', () => {
  it.each([
    ['undefined', undefined],
    ['null', null],
    ['an empty object', {}],
  ])('Should send only credentials when params are %s', async (params) => {
    respondWith(ok());

    await trelloClient.get('/cards', { params });

    expect([...sentUrl().searchParams.keys()].sort()).toEqual(['key', 'token']);
  });

  it('Should drop null and undefined values when params contain them', async () => {
    respondWith(ok());

    await trelloClient.get('/cards', {
      params: { a: undefined, b: null, c: '' },
    });

    const url = sentUrl();
    expect(url.searchParams.has('a')).toBe(false);
    expect(url.searchParams.has('b')).toBe(false);
    expect(url.searchParams.get('c')).toBe('');
  });

  it('Should keep a very long value intact when it is sent as a query param', async () => {
    respondWith(ok());
    const value = 'x'.repeat(10000);

    await trelloClient.get('/cards', { params: { q: value } });

    expect(sentUrl().searchParams.get('q')).toBe(value);
  });

  it('Should encode special and Unicode characters when they are query values', async () => {
    respondWith(ok());
    const value = 'Ñandú 🚀 & more=1?#';

    await trelloClient.get('/cards', { params: { name: value } });

    expect(sentUrl().searchParams.get('name')).toBe(value);
  });
});
