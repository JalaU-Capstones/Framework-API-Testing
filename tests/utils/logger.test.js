const { createTestLogEntry, logTestEvent } = require('../../src/utils/logger');

afterEach(() => {
  jest.restoreAllMocks();
});

describe('Structured test logger', () => {
  it('creates a timestamped structured entry with default metadata', () => {
    const entry = createTestLogEntry({
      event: 'request.completed',
      testCaseId: 'CARD-01',
    });

    expect(entry).toMatchObject({
      level: 'info',
      event: 'request.completed',
      testCaseId: 'CARD-01',
      details: {},
    });
    expect(Number.isNaN(Date.parse(entry.timestamp))).toBe(false);
  });

  it('serializes entries through the requested logger method', () => {
    const logger = { warn: jest.fn() };
    const entry = createTestLogEntry({
      level: 'warn',
      event: 'request.retry',
      details: { attempt: 2 },
    });

    logTestEvent(entry, logger);

    expect(logger.warn).toHaveBeenCalledWith(JSON.stringify(entry));
  });

  it('uses the console logger by default', () => {
    const consoleObject = console;
    const consoleInfo = jest
      .spyOn(consoleObject, 'info')
      .mockImplementation(() => {});
    const entry = createTestLogEntry({ event: 'suite.started' });
    logTestEvent(entry);
    logTestEvent(entry);
    expect(consoleInfo).toHaveBeenCalledWith(JSON.stringify(entry));
    expect(consoleInfo).toHaveBeenCalledWith(JSON.stringify(entry));
  });

  it('rejects unsupported log levels instead of silently dropping events', () => {
    expect(() =>
      logTestEvent({ level: 'trace' }, { trace: 'not a logger function' })
    ).toThrow('Unsupported log level: trace');
  });
});
