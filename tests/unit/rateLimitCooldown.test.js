jest.mock('../../src/config/configuration', () => ({
  trelloBaseUrl: 'https://trello.test/1',
  trelloApiKey: 'test-api-key',
  trelloToken: 'test-api-token',
  trelloWorkspaceId: '',
}));

const crypto = require('node:crypto');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const configuration = require('../../src/config/configuration');
const trelloClient = require('../../src/api/trelloClient');
const {
  RATE_LIMIT_BACKOFF_FLOOR_MS,
  rateLimitBackoffMs,
} = require('../../src/utils/rateLimitCooldown');

const originalDelay = process.env.TEST_STEP_DELAY_MS;
const originalAdapter = trelloClient.defaults.adapter;
let stateDirectory;

function installAdapter(outcomes) {
  const calls = [];
  trelloClient.defaults.adapter = async (config) => {
    calls.push(config);
    const outcome = outcomes.shift();
    const response = {
      status: outcome.status,
      statusText: '',
      headers: outcome.headers || {},
      data: outcome.data || {},
      config,
      request: {},
    };
    if (config.validateStatus(response.status)) return response;
    throw Object.assign(
      new Error(`Request failed with status ${response.status}`),
      {
        config,
        response,
      }
    );
  };
  return calls;
}

beforeAll(() => {
  configuration.trelloWorkspaceId = 'rate-limit-workspace';
  configuration.trelloApiKey = `rate-limit-test-${process.pid}-${Date.now()}`;
  const hash = crypto
    .createHash('sha256')
    .update(configuration.trelloApiKey)
    .digest('hex')
    .slice(0, 12);
  stateDirectory = path.join(os.tmpdir(), `framework-api-scheduler-${hash}`);
});

beforeEach(() => {
  jest.useFakeTimers({ now: 1700000000000 });
  process.env.TEST_STEP_DELAY_MS = '1';
  fs.rmSync(stateDirectory, { recursive: true, force: true });
});

afterEach(() => {
  jest.useRealTimers();
});

afterAll(() => {
  fs.rmSync(stateDirectory, { recursive: true, force: true });
  trelloClient.defaults.adapter = originalAdapter;
  if (originalDelay === undefined) delete process.env.TEST_STEP_DELAY_MS;
  else process.env.TEST_STEP_DELAY_MS = originalDelay;
});

describe('[type:unit][area:pacing][importance:critical][suite:regression] Rate-limit cooldown', () => {
  it('uses the safe floor and honors Retry-After and rate interval headers', () => {
    const now = 1700000000000;
    expect(rateLimitBackoffMs({ 'retry-after': '0' }, now)).toBe(
      RATE_LIMIT_BACKOFF_FLOOR_MS
    );
    expect(rateLimitBackoffMs({ 'Retry-After': '12' }, now)).toBe(12000);
    expect(
      rateLimitBackoffMs(
        {
          'retry-after': new Date(now + 20000).toUTCString(),
          'x-rate-limit-api-key-interval': '25',
        },
        now
      )
    ).toBe(25000);
    expect(
      rateLimitBackoffMs({ 'x-rate-limit-api-token-interval-ms': '30000' }, now)
    ).toBe(30000);
    expect(rateLimitBackoffMs({}, now)).toBe(RATE_LIMIT_BACKOFF_FLOOR_MS);
  });

  it('does not retry a 429 and lets owned cleanup proceed after cooldown', async () => {
    const calls = installAdapter([
      { status: 429, headers: { 'retry-after': '0' } },
      { status: 200 },
    ]);
    const limitedWrite = trelloClient.put('/cards/owned-card', null, {
      validateStatus: () => true,
    });

    await jest.advanceTimersByTimeAsync(1);
    const recordedAt = Date.now();
    const state = JSON.parse(
      fs.readFileSync(path.join(stateDirectory, 'state.json'), 'utf8')
    );
    expect(state.cooldownUntil).toBe(recordedAt + RATE_LIMIT_BACKOFF_FLOOR_MS);
    await jest.advanceTimersByTimeAsync(RATE_LIMIT_BACKOFF_FLOOR_MS);
    await expect(limitedWrite).resolves.toMatchObject({ status: 429 });
    expect(calls).toHaveLength(1);

    const cleanup = trelloClient.delete('/cards/owned-card');
    await Promise.resolve();
    await jest.advanceTimersByTimeAsync(1);

    await expect(cleanup).resolves.toMatchObject({ status: 200 });
    expect(calls).toHaveLength(2);
    expect(calls[0].method).toBe('put');
    expect(calls[1].method).toBe('delete');
  });

  it('records cooldown for rejected 429 responses too', async () => {
    const calls = installAdapter([{ status: 429 }]);
    const request = trelloClient.get('/cards/owned-card');
    const outcome = expect(request).rejects.toMatchObject({
      response: { status: 429 },
    });

    await jest.advanceTimersByTimeAsync(1);
    const recordedAt = Date.now();
    await jest.advanceTimersByTimeAsync(RATE_LIMIT_BACKOFF_FLOOR_MS);
    await outcome;
    expect(calls).toHaveLength(1);
    const state = JSON.parse(
      fs.readFileSync(path.join(stateDirectory, 'state.json'), 'utf8')
    );
    expect(state.cooldownUntil).toBe(recordedAt + RATE_LIMIT_BACKOFF_FLOOR_MS);
  });
});
