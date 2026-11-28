const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawn } = require('node:child_process');
const {
  appendLogEntry,
  createTestLogEntry,
  logTestEvent,
} = require('../../src/utils/logger');
const {
  mergeWorkerLogs,
  readLogEntries,
} = require('../../src/utils/logReport');

const temporaryDirectories = [];

afterEach(() => {
  jest.restoreAllMocks();
  temporaryDirectories.forEach((directory) =>
    fs.rmSync(directory, { recursive: true, force: true })
  );
  temporaryDirectories.length = 0;
});

function createTemporaryDirectory(prefix) {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), prefix));
  temporaryDirectories.push(directory);
  return directory;
}

describe('[type:unit][area:logging][importance:low][suite:regression] Structured test logger', () => {
  it('creates a timestamped structured entry with default metadata', () => {
    const entry = createTestLogEntry({
      event: 'request.completed',
      testCaseId: 'CARD-01',
    });

    expect(entry).toMatchObject({
      level: 'info',
      runId: expect.any(String),
      workerId: expect.any(String),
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
    expect(() =>
      createTestLogEntry({ level: 'trace', event: 'request.failed' })
    ).toThrow('Unsupported log level: trace');
  });

  it('redacts credentials, headers, and secret-bearing request containers', () => {
    const originalApiKey = process.env.TRELLO_API_KEY;
    const originalToken = process.env.TRELLO_TOKEN;
    process.env.TRELLO_API_KEY = 'api-secret-value';
    process.env.TRELLO_TOKEN = 'token-secret-value';

    try {
      const entry = createTestLogEntry({
        event: 'request.failed',
        details: {
          apiKey: 'secret-key',
          headers: { authorization: 'Bearer header-secret' },
          params: { token: 'parameter-secret' },
          message: 'request token=inline-secret',
        },
      });

      expect(JSON.stringify(entry)).not.toMatch(
        /api-secret-value|token-secret-value|secret-key|header-secret|parameter-secret|inline-secret/
      );
      expect(entry.details).toMatchObject({
        apiKey: '[REDACTED]',
        headers: '[REDACTED]',
        params: '[REDACTED]',
      });
    } finally {
      if (originalApiKey === undefined) {
        delete process.env.TRELLO_API_KEY;
      } else {
        process.env.TRELLO_API_KEY = originalApiKey;
      }
      if (originalToken === undefined) {
        delete process.env.TRELLO_TOKEN;
      } else {
        process.env.TRELLO_TOKEN = originalToken;
      }
    }
  });

  it('redacts circular, binary, and unknown values safely', () => {
    const circular = { name: 'safe' };
    circular.self = circular;
    const entry = createTestLogEntry({
      event: 'request.failed',
      details: {
        circular,
        binary: Buffer.from('sensitive'),
        unknown: undefined,
      },
    });

    expect(entry.details.circular.self).toBe('[CIRCULAR]');
    expect(entry.details.binary).toBe('[BINARY DATA OMITTED]');
    expect(entry.details.unknown).toBe('undefined');
  });

  it('appends one JSON object per line without rewriting prior records', () => {
    const directory = createTemporaryDirectory('logger-');
    const filePath = path.join(directory, 'run.jsonl');
    const first = createTestLogEntry({ event: 'request.started' });
    const second = createTestLogEntry({ event: 'request.completed' });

    appendLogEntry(first, filePath);
    appendLogEntry(second, filePath);

    const lines = fs.readFileSync(filePath, 'utf8').trim().split('\n');
    expect(lines.map((line) => JSON.parse(line))).toEqual([first, second]);
  });

  it('keeps concurrent worker appends as complete JSONL records', async () => {
    const directory = createTemporaryDirectory('logger-workers-');
    const workerDirectory = path.join(directory, 'workers');
    const filePath = path.join(directory, 'run.jsonl');
    const loggerPath = path.resolve(__dirname, '../../src/utils/logger.js');
    const script = `
      const { appendLogEntry, createTestLogEntry } = require(${JSON.stringify(loggerPath)});
      for (let index = 0; index < 25; index += 1) {
        appendLogEntry(createTestLogEntry({
          event: 'test.passed',
          testCaseId: process.env.JEST_WORKER_ID + '-' + index,
        }));
      }
    `;
    const workers = [];
    for (let index = 0; index < 4; index += 1) {
      workers.push(
        new Promise((resolve, reject) => {
          const child = spawn(process.execPath, ['-e', script], {
            env: {
              ...process.env,
              JEST_LOG_FILE: filePath,
              JEST_LOG_WORKER_DIRECTORY: workerDirectory,
              JEST_LOG_RUN_ID: 'parallel-run',
              JEST_WORKER_ID: String(index + 1),
            },
            stdio: 'ignore',
          });
          child.once('error', reject);
          child.once('exit', (code) => {
            if (code === 0) {
              resolve();
            } else {
              reject(new Error(`Worker exited with status ${code}`));
            }
          });
        })
      );
    }

    await Promise.all(workers);
    const entries = mergeWorkerLogs(workerDirectory, filePath);

    expect(entries).toHaveLength(100);
    expect(readLogEntries(filePath)).toHaveLength(100);
    entries.forEach((entry) => {
      expect(entry).toMatchObject({
        runId: 'parallel-run',
        event: 'test.passed',
      });
    });
  });
});
