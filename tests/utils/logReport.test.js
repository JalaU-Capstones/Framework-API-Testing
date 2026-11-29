const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const {
  createRunReport,
  readLogEntries,
  writeRunReport,
} = require('../../src/utils/logReport');
const { cleanRetainedRuns } = require('../../src/utils/logRetention');

let rootDirectory;
let logDirectory;
let reportDirectory;

function entry(event, testCaseId = 'jest', details = {}) {
  return {
    timestamp: new Date().toISOString(),
    runId: 'run-1',
    workerId: '1',
    level: 'info',
    event,
    testCaseId,
    details,
  };
}

function writeRun(runId, completed, modifiedAt = Date.now()) {
  const filePath = path.join(logDirectory, `${runId}.jsonl`);
  const entries = [
    { ...entry('run.started'), runId },
    ...(completed
      ? [
          {
            ...entry('run.completed', 'jest', {
              status: 'passed',
              durationMs: 0,
            }),
            runId,
          },
        ]
      : []),
  ];
  fs.writeFileSync(
    filePath,
    `${entries.map((record) => JSON.stringify(record)).join('\n')}\n`
  );
  fs.utimesSync(filePath, modifiedAt / 1000, modifiedAt / 1000);
  return filePath;
}

beforeEach(() => {
  rootDirectory = fs.mkdtempSync(path.join(os.tmpdir(), 'log-report-'));
  logDirectory = path.join(rootDirectory, 'logs');
  reportDirectory = path.join(rootDirectory, 'summary');
  fs.mkdirSync(logDirectory);
});

afterEach(() => {
  fs.rmSync(rootDirectory, { recursive: true, force: true });
});

describe('[type:unit][area:logging][importance:low][suite:regression] Persistent log reports', () => {
  it('aggregates run, suite, test, and failure data', () => {
    const records = [
      entry('run.started'),
      entry('suite.completed', 'labels.test.js', { status: 'failed' }),
      entry('test.failed', 'Labels > creates label', {
        failureMessages: ['expected status 200'],
      }),
      entry('test.failed', 'Labels > creates label'),
      entry('test.passed', 'Labels > lists labels'),
      entry('run.completed', 'jest', {
        status: 'failed',
        durationMs: 125,
      }),
    ];

    expect(createRunReport(records)).toMatchObject({
      runId: 'run-1',
      status: 'failed',
      durationMs: 125,
      suites: { total: 1, passed: 0, failed: 1 },
      tests: { total: 3, passed: 1, failed: 2, skipped: 0 },
      failures: {
        total: 2,
        byEvent: { 'test.failed': 2 },
        byTestCaseId: { 'Labels > creates label': 2 },
      },
    });
  });

  it('Should ignore operational failure events when counting run failures', () => {
    const records = [
      entry('run.started'),
      entry('request.failed', 'unknown', { status: 404 }),
      entry('hook.failed', 'createTestBoard', { message: 'expected' }),
      entry('test.passed', 'Boards > rejects an invalid id', {
        status: 'passed',
      }),
      entry('run.completed', 'jest', { status: 'passed', durationMs: 10 }),
    ];

    expect(createRunReport(records)).toMatchObject({
      status: 'passed',
      tests: { total: 1, passed: 1, failed: 0 },
      failures: { total: 0, byEvent: {}, byTestCaseId: {} },
    });
  });

  it('writes JSON and Markdown summaries from validated JSONL records', () => {
    const logPath = writeRun('run-1', true);
    const records = readLogEntries(logPath);
    const report = createRunReport(records);
    const written = writeRunReport(report, reportDirectory);

    expect(JSON.parse(fs.readFileSync(written.jsonPath, 'utf8'))).toEqual(
      report
    );
    expect(fs.readFileSync(written.markdownPath, 'utf8')).toContain(
      'Status: passed'
    );
  });

  it('rejects malformed or incomplete log records', () => {
    const filePath = path.join(logDirectory, 'invalid.jsonl');
    fs.writeFileSync(filePath, '{"timestamp":"not-json"}\n');

    expect(() => readLogEntries(filePath)).toThrow(
      'Invalid log entry at line 1'
    );
  });

  it('removes expired and excess completed runs while preserving active runs', () => {
    const now = Date.now();
    writeRun('expired', true, now - 3 * 24 * 60 * 60 * 1000);
    writeRun('older', true, now - 10000);
    writeRun('newest', true, now - 5000);
    writeRun('active', false, now - 20000);
    fs.mkdirSync(reportDirectory);
    ['expired', 'older', 'newest', 'active'].forEach((runId) => {
      fs.writeFileSync(path.join(reportDirectory, `${runId}.json`), '{}');
      fs.writeFileSync(path.join(reportDirectory, `${runId}.md`), 'report');
    });

    expect(
      cleanRetainedRuns(logDirectory, reportDirectory, {
        maxAgeDays: 1,
        maxRuns: 1,
        now,
      })
    ).toEqual(expect.arrayContaining(['expired', 'older']));
    expect(fs.existsSync(path.join(logDirectory, 'newest.jsonl'))).toBe(true);
    expect(fs.existsSync(path.join(logDirectory, 'active.jsonl'))).toBe(true);
    expect(fs.existsSync(path.join(reportDirectory, 'expired.json'))).toBe(
      false
    );
  });
});
