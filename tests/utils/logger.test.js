const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const {
  appendLogEntry,
  createTestLogEntry,
  logTestEvent,
  mergeWorkerLogs,
  readLogEntries,
} = require('../../src/utils/logger');

function createTemporaryDirectory(prefix) {
  return fs.mkdtempSync(path.join(os.tmpdir(), prefix));
}

describe('[type:unit][area:logging][importance:low][suite:regression] Logger utilities', () => {
  afterEach(() => {
    jest.restoreAllMocks();
  });

  it('Should use the console logger when no file sink is configured', () => {
    const consoleInfo = jest
      .spyOn(console, 'info')
      .mockImplementation(() => {});

    const entry = createTestLogEntry({
      event: 'suite.started',
    });

    logTestEvent(entry);

    expect(consoleInfo).toHaveBeenCalledTimes(1);
    expect(consoleInfo).toHaveBeenCalledWith(JSON.stringify(entry));
  });

  it('Should merge every worker append without loss when workers write concurrently', () => {
    const directory = createTemporaryDirectory('logger-workers-');
    const workerDirectory = path.join(directory, 'workers');
    const filePath = path.join(directory, 'run.jsonl');

    jest.replaceProperty(process, 'env', {
      ...process.env,
      JEST_LOG_FILE: filePath,
      JEST_LOG_WORKER_DIRECTORY: workerDirectory,
      JEST_LOG_RUN_ID: 'parallel-run',
    });

    for (let index = 0; index < 25; index += 1) {
      for (const workerId of ['1', '2', '3', '4']) {
        appendLogEntry(
          createTestLogEntry({
            event: 'test.passed',
            workerId,
            testCaseId: `${workerId}-${index}`,
          })
        );
      }
    }

    const entries = mergeWorkerLogs(workerDirectory, filePath);

    expect(entries).toHaveLength(100);
    expect(new Set(entries.map((entry) => entry.testCaseId)).size).toBe(100);
    expect(readLogEntries(filePath)).toHaveLength(100);
  });
});
