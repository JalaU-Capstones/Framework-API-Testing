const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

let temporaryDirectory;

beforeEach(() => {
  jest.resetModules();
  temporaryDirectory = fs.mkdtempSync(
    path.join(os.tmpdir(), 'persistent-logger-')
  );
  process.env.TEST_LOG_DIRECTORY = path.join(temporaryDirectory, 'logs');
  process.env.TEST_REPORT_DIRECTORY = path.join(temporaryDirectory, 'summary');
  process.env.TEST_LOG_MAX_AGE_DAYS = '30';
  process.env.TEST_LOG_MAX_RETAINED_RUNS = '20';
  delete process.env.JEST_LOG_FILE;
  delete process.env.JEST_LOG_RUN_ID;
  delete process.env.JEST_LOG_WORKER_DIRECTORY;
  delete process.env.JEST_LOG_STARTED_AT;
});

afterEach(() => {
  fs.rmSync(temporaryDirectory, { recursive: true, force: true });
  delete process.env.TEST_LOG_DIRECTORY;
  delete process.env.TEST_REPORT_DIRECTORY;
  delete process.env.TEST_LOG_MAX_AGE_DAYS;
  delete process.env.TEST_LOG_MAX_RETAINED_RUNS;
  delete process.env.JEST_LOG_FILE;
  delete process.env.JEST_LOG_RUN_ID;
  delete process.env.JEST_LOG_WORKER_DIRECTORY;
  delete process.env.JEST_LOG_STARTED_AT;
});

describe('[type:unit][area:logging][importance:low][suite:regression] Persistent logger infrastructure', () => {
  it('initializes a run and writes a run-started JSONL record', async () => {
    const setup = require('../../src/utils/jestLogSetup');

    await setup();

    expect(process.env.JEST_LOG_RUN_ID).toEqual(expect.any(String));
    expect(process.env.JEST_LOG_FILE).toContain(
      `${process.env.JEST_LOG_RUN_ID}.jsonl`
    );
    expect(process.env.JEST_LOG_WORKER_DIRECTORY).toContain(
      process.env.JEST_LOG_RUN_ID
    );
  });

  it('generates JSON and Markdown reports for successful and failed suites', async () => {
    const setup = require('../../src/utils/jestLogSetup');
    const jestLogReporter = require('../../src/utils/jestLogReporter');
    await setup();

    const reporter = new jestLogReporter();
    reporter.onRunComplete(new Set(['project']), {
      success: false,
      wasInterrupted: false,
      startTime: Date.now() - 20,
      testResults: [
        {
          testFilePath: path.join(process.cwd(), 'tests/labels.test.js'),
          testExecError: null,
          numTotalTests: 2,
          numPassingTests: 1,
          numFailingTests: 1,
          numPendingTests: 0,
          testResults: [
            {
              status: 'passed',
              ancestorTitles: ['Labels'],
              title: 'creates a label',
              failureMessages: [],
            },
            {
              status: 'failed',
              ancestorTitles: ['Labels'],
              title: 'rejects an invalid label',
              failureMessages: ['Expected 400'],
            },
          ],
        },
      ],
    });

    const reportDirectory = process.env.TEST_REPORT_DIRECTORY;
    const jsonPath = path.join(
      reportDirectory,
      `${process.env.JEST_LOG_RUN_ID}.json`
    );
    const markdownPath = path.join(
      reportDirectory,
      `${process.env.JEST_LOG_RUN_ID}.md`
    );
    const logPath = process.env.JEST_LOG_FILE;

    expect(JSON.parse(fs.readFileSync(jsonPath, 'utf8'))).toMatchObject({
      status: 'failed',
      suites: { total: 1, passed: 0, failed: 1 },
      tests: { total: 2, passed: 1, failed: 1, skipped: 0 },
    });
    expect(fs.readFileSync(markdownPath, 'utf8')).toContain('Status: failed');
    expect(fs.readFileSync(logPath, 'utf8').trim().split('\n')).toHaveLength(5);
  });

  describe.each([
    {
      label: 'every suite passes',
      suite: { testExecError: null, numFailingTests: 0 },
      expected: 'passed',
    },
    {
      label: 'a suite reports failing tests',
      suite: { testExecError: null, numFailingTests: 2 },
      expected: 'failed',
    },
    {
      label: 'a suite fails to execute',
      suite: { testExecError: new Error('boom'), numFailingTests: 0 },
      expected: 'failed',
    },
  ])('Run status when $label', ({ suite, expected }) => {
    it(`Should record ${expected} even though Jest has not set results.success`, async () => {
      const setup = require('../../src/utils/jestLogSetup');
      const jestLogReporter = require('../../src/utils/jestLogReporter');
      await setup();

      new jestLogReporter().onRunComplete(new Set(['project']), {
        success: false,
        wasInterrupted: false,
        startTime: Date.now() - 20,
        testResults: [
          {
            testFilePath: path.join(process.cwd(), 'tests/labels.test.js'),
            numTotalTests: 1,
            numPassingTests: 1,
            numPendingTests: 0,
            testResults: [],
            ...suite,
          },
        ],
      });

      const summary = JSON.parse(
        fs.readFileSync(
          path.join(
            process.env.TEST_REPORT_DIRECTORY,
            `${process.env.JEST_LOG_RUN_ID}.json`
          ),
          'utf8'
        )
      );
      expect(summary.status).toBe(expected);
    });
  });

  it('accepts supported configuration values and rejects invalid retention', () => {
    jest.resetModules();
    process.env.TEST_LOG_MAX_AGE_DAYS = '7';
    process.env.TEST_LOG_MAX_RETAINED_RUNS = '3';
    process.env.TEST_LOG_DIRECTORY = 'custom/logs';
    process.env.TEST_REPORT_DIRECTORY = 'custom/reports';

    const configuration = require('../../src/config/configuration');
    expect(configuration.testLogMaxAgeDays).toBe(7);
    expect(configuration.testLogMaxRetainedRuns).toBe(3);
    expect(configuration.testLogDirectory).toBe('custom/logs');
    expect(configuration.testReportDirectory).toBe('custom/reports');

    process.env.TEST_LOG_MAX_AGE_DAYS = '-1';
    expect(() => configuration.testLogMaxAgeDays).toThrow(
      'TEST_LOG_MAX_AGE_DAYS must be a non-negative integer'
    );
  });
});
