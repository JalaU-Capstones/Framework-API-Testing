const { retryTransientRequest } = require('../../src/utils/retry');

describe('[type:unit][area:api][importance:high][suite:regression] Transient request retry', () => {
  it('Should retry a socket hang up with bounded attempts', async () => {
    const operation = jest
      .fn()
      .mockRejectedValueOnce(new Error('socket hang up'))
      .mockResolvedValue('complete');

    await expect(retryTransientRequest(operation)).resolves.toBe('complete');
    expect(operation).toHaveBeenCalledTimes(2);
  });

  it('Should not retry a non-transient error', async () => {
    const error = Object.assign(new Error('bad request'), {
      response: { status: 400 },
    });
    const operation = jest.fn().mockRejectedValue(error);

    await expect(retryTransientRequest(operation)).rejects.toBe(error);
    expect(operation).toHaveBeenCalledTimes(1);
  });
});
