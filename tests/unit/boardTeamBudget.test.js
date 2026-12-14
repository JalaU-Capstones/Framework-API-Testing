jest.mock('../../src/config/configuration', () => ({
  trelloWorkspaceId: 'mock-team',
  trelloApiKey: 'fake',
  trelloToken: 'fake',
}));
jest.mock('node:fs', () => ({
  mkdirSync: jest.fn(),
  rmSync: jest.fn(),
  readFileSync: jest.fn(),
  writeFileSync: jest.fn(),
}));
const fs = require('node:fs');
const { schedule, BUDGETS } = require('../../src/utils/outboundScheduler');

test('mixed module calls stay inside the shared 38-request rolling ceiling', async () => {
  jest.useFakeTimers();
  const saved = {
    owner: process.env.TEST_REQUEST_MODULE,
    delay: process.env.TEST_STEP_DELAY_MS,
  };
  delete process.env.TEST_REQUEST_MODULE;
  process.env.TEST_STEP_DELAY_MS = '1';
  let state = '{}';
  const stamps = [];
  fs.readFileSync.mockImplementation(() => state);
  fs.writeFileSync.mockImplementation((file, content) => {
    if (file.endsWith('state.json')) state = content;
  });
  try {
    const pending = (async () => {
      for (let i = 0; i < 75; i += 1) {
        const url = ['/boards/b', '/cards/c', '/labels/l', '/checklists/k'][
          i % 4
        ];
        const { category } = await schedule({ url });
        stamps.push({ at: Date.now(), category });
      }
    })();
    await jest.runAllTimersAsync();
    await pending;
    expect(stamps).toHaveLength(75);
    for (const { at, category } of stamps) {
      const window = stamps.filter((s) => s.at <= at && at - s.at < 10000);
      expect(window.length).toBeLessThanOrEqual(38);
      expect(
        window.filter((s) => s.category === category).length
      ).toBeLessThanOrEqual(BUDGETS[category]);
    }
  } finally {
    if (saved.owner === undefined) delete process.env.TEST_REQUEST_MODULE;
    else process.env.TEST_REQUEST_MODULE = saved.owner;
    if (saved.delay === undefined) delete process.env.TEST_STEP_DELAY_MS;
    else process.env.TEST_STEP_DELAY_MS = saved.delay;
    jest.useRealTimers();
  }
});
