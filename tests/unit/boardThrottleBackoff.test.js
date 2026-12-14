const {
  waitForThrottleBackoff,
} = require('../../src/utils/boardThrottleBackoff');

beforeEach(() => jest.useFakeTimers());
afterEach(() => jest.useRealTimers());

test.each([{}, { 'retry-after': '0' }])(
  'waits at least 10 seconds when Retry-After is missing or zero: %p',
  async (headers) => {
    const waiting = waitForThrottleBackoff(headers);
    await jest.advanceTimersByTimeAsync(9999);
    let settled = false;
    waiting.then(() => {
      settled = true;
    });
    await Promise.resolve();
    expect(settled).toBe(false);
    await jest.advanceTimersByTimeAsync(1);
    await expect(waiting).resolves.toBeUndefined();
  }
);

test('waits longer when Retry-After exceeds the token interval', async () => {
  const waiting = waitForThrottleBackoff({ 'retry-after': '12' });
  await jest.advanceTimersByTimeAsync(11999);
  let settled = false;
  waiting.then(() => {
    settled = true;
  });
  await Promise.resolve();
  expect(settled).toBe(false);
  await jest.advanceTimersByTimeAsync(1);
  await expect(waiting).resolves.toBeUndefined();
});

test('honors reported quota interval headers before allowing cleanup', async () => {
  let settled = false;
  const pending = waitForThrottleBackoff({
    'x-rate-limit-api-token-interval-ms': '20000',
  }).then(() => {
    settled = true;
  });
  await jest.advanceTimersByTimeAsync(19999);
  expect(settled).toBe(false);
  await jest.advanceTimersByTimeAsync(1);
  await pending;
  expect(settled).toBe(true);
});
