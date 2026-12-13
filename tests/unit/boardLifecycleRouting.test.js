const fs = require('node:fs');
const vm = require('node:vm');
const source = fs.readFileSync(
  require.resolve('../integration/integrationLifecycle'),
  'utf8'
);

test.each([false, true])(
  'board ownership applies through cleanup (failure=%s)',
  async (fail) => {
    const env = {};
    const callbacks = {};
    const error = new Error('cleanup failure');
    const cleanup = jest.fn(async () => {
      expect(env.TEST_REQUEST_MODULE).toBe('board');
      if (fail) throw error;
    });
    vm.runInNewContext(source, {
      process: { env },
      expect: {
        getState: () => ({
          testPath: '/tests/integration/boards/boards.integration.test.js',
        }),
      },
      beforeAll: (fn) => {
        callbacks.before = fn;
      },
      afterAll: (fn) => {
        callbacks.after = fn;
      },
      require: (id) =>
        id.includes('testContext')
          ? { testContext: { begin: jest.fn() } }
          : { cleanupTrackedResources: cleanup },
    });
    callbacks.before();
    expect(env.TEST_REQUEST_MODULE).toBe('board');
    if (fail) await expect(callbacks.after()).rejects.toBe(error);
    else await callbacks.after();
    expect(cleanup).toHaveBeenCalledTimes(1);
    expect(env.TEST_REQUEST_MODULE).toBeUndefined();
  }
);
