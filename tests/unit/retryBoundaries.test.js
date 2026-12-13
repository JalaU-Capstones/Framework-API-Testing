const {
  isTransientError,
  retryTransientRequest,
} = require('../../src/utils/retry');

const transient = (code = 'ECONNRESET') =>
  Object.assign(new Error('transient'), { code });
const withStatus = (status) =>
  Object.assign(new Error('http'), { response: { status } });

beforeEach(() => jest.useFakeTimers());
afterEach(() => jest.useRealTimers());

describe('[type:unit][area:api][importance:high][suite:regression] Retry limits', () => {
  it('Should stop after exactly the configured attempts when every attempt fails transiently', async () => {
    const error = transient();
    const operation = jest.fn().mockRejectedValue(error);
    const outcome = expect(
      retryTransientRequest(operation, { attempts: 3, initialDelayMs: 100 })
    ).rejects.toBe(error);

    await jest.advanceTimersByTimeAsync(99);
    expect(operation).toHaveBeenCalledTimes(1);
    await jest.advanceTimersByTimeAsync(1);
    expect(operation).toHaveBeenCalledTimes(2);
    await jest.advanceTimersByTimeAsync(199);
    expect(operation).toHaveBeenCalledTimes(2);
    await jest.advanceTimersByTimeAsync(1);
    expect(operation).toHaveBeenCalledTimes(3);
    await outcome;
    await jest.advanceTimersByTimeAsync(10000);
    expect(operation).toHaveBeenCalledTimes(3);
  });

  it('Should not retry when only one attempt is allowed', async () => {
    const error = transient();
    const operation = jest.fn().mockRejectedValue(error);

    await expect(
      retryTransientRequest(operation, { attempts: 1 })
    ).rejects.toBe(error);
    expect(operation).toHaveBeenCalledTimes(1);
  });

  it('Should resolve when the last allowed attempt succeeds', async () => {
    const operation = jest
      .fn()
      .mockRejectedValueOnce(transient())
      .mockRejectedValueOnce(transient())
      .mockResolvedValueOnce('ok');
    const outcome = retryTransientRequest(operation, { attempts: 3 });

    await jest.advanceTimersByTimeAsync(300);

    await expect(outcome).resolves.toBe('ok');
    expect(operation).toHaveBeenCalledTimes(3);
  });

  it.each([
    'ECONNABORTED',
    'ECONNRESET',
    'EAI_AGAIN',
    'ENETUNREACH',
    'ETIMEDOUT',
  ])('Should retry once when the error code is %s', async (code) => {
    const operation = jest
      .fn()
      .mockRejectedValueOnce(transient(code))
      .mockResolvedValueOnce('ok');
    const outcome = retryTransientRequest(operation);

    await jest.advanceTimersByTimeAsync(100);

    await expect(outcome).resolves.toBe('ok');
  });

  it.each([408, 500, 502, 503, 504])(
    'Should retry once when the HTTP status is %i',
    async (status) => {
      const operation = jest
        .fn()
        .mockRejectedValueOnce(withStatus(status))
        .mockResolvedValueOnce('ok');
      const outcome = retryTransientRequest(operation);

      await jest.advanceTimersByTimeAsync(100);

      await expect(outcome).resolves.toBe('ok');
    }
  );

  it('Should not retry when the HTTP status is 429', async () => {
    const error = withStatus(429);
    const operation = jest.fn().mockRejectedValue(error);

    await expect(retryTransientRequest(operation)).rejects.toBe(error);
    expect(operation).toHaveBeenCalledTimes(1);
  });

  it('Should not retry an API key or token limit error', () => {
    expect(
      isTransientError({
        response: { data: { message: 'API_TOKEN_LIMIT_EXCEEDED' } },
      })
    ).toBe(false);
  });

  it.each([400, 401, 403, 404])(
    'Should not retry when the HTTP status is %i',
    async (status) => {
      const error = withStatus(status);
      const operation = jest.fn().mockRejectedValue(error);

      await expect(retryTransientRequest(operation)).rejects.toBe(error);
      expect(operation).toHaveBeenCalledTimes(1);
    }
  );

  it.each([
    undefined,
    null,
    {},
    new Error('bad request'),
    { code: 'ENOTFOUND' },
  ])('Should classify %p as not transient', (error) => {
    expect(isTransientError(error)).toBe(false);
  });
});
