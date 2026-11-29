const fs = require('node:fs');
const path = require('node:path');

const REQUIRED_FIELDS = [
  'timestamp',
  'runId',
  'workerId',
  'level',
  'event',
  'testCaseId',
  'details',
];

function validateLogEntry(entry, lineNumber) {
  if (
    !entry ||
    typeof entry !== 'object' ||
    REQUIRED_FIELDS.some((field) => !(field in entry)) ||
    typeof entry.timestamp !== 'string' ||
    typeof entry.runId !== 'string' ||
    typeof entry.workerId !== 'string' ||
    !['debug', 'info', 'warn', 'error'].includes(entry.level) ||
    typeof entry.event !== 'string' ||
    !/^[a-z][a-z0-9]*(\.[a-z][a-z0-9]*)+$/.test(entry.event) ||
    typeof entry.testCaseId !== 'string' ||
    !entry.details ||
    typeof entry.details !== 'object' ||
    Array.isArray(entry.details)
  ) {
    throw new TypeError(`Invalid log entry at line ${lineNumber}`);
  }
  if (Number.isNaN(Date.parse(entry.timestamp))) {
    throw new TypeError(`Invalid timestamp at line ${lineNumber}`);
  }
}

function readLogEntries(filePath) {
  return fs
    .readFileSync(filePath, 'utf8')
    .split(/\r?\n/)
    .filter(Boolean)
    .map((line, index) => {
      let entry;
      try {
        entry = JSON.parse(line);
      } catch (error) {
        throw new SyntaxError(
          `Invalid JSONL at line ${index + 1}: ${error.message}`
        );
      }
      validateLogEntry(entry, index + 1);
      return entry;
    });
}

function mergeWorkerLogs(workerDirectory, outputPath) {
  const workerFiles = fs
    .readdirSync(workerDirectory)
    .filter((name) => /^worker-\d+\.jsonl$/.test(name))
    .map((name) => path.join(workerDirectory, name));
  if (workerFiles.length === 0) {
    throw new Error(`No worker logs found in ${workerDirectory}`);
  }

  const entries = workerFiles
    .flatMap(readLogEntries)
    .sort((left, right) => left.timestamp.localeCompare(right.timestamp));
  fs.mkdirSync(path.dirname(outputPath), { recursive: true });
  fs.writeFileSync(
    outputPath,
    `${entries.map((entry) => JSON.stringify(entry)).join('\n')}\n`,
    { flag: 'wx' }
  );
  return entries;
}

// Only test and suite outcomes are run failures. Operational events such as
// request.failed or hook.failed also end in .failed, but a test that asserts
// an error path logs them while still passing.
const FAILURE_EVENTS = Object.freeze(['test.failed', 'suite.failed']);

function groupFailures(entries) {
  const failures = entries.filter((entry) =>
    FAILURE_EVENTS.includes(entry.event)
  );
  const byEvent = {};
  const byTestCaseId = {};

  failures.forEach((failure) => {
    byEvent[failure.event] = (byEvent[failure.event] || 0) + 1;
    byTestCaseId[failure.testCaseId] =
      (byTestCaseId[failure.testCaseId] || 0) + 1;
  });

  return { total: failures.length, byEvent, byTestCaseId };
}

function createRunReport(entries) {
  const runStart = entries.find((entry) => entry.event === 'run.started');
  const runEnd = [...entries]
    .reverse()
    .find((entry) => entry.event === 'run.completed');
  const suites = entries.filter((entry) => entry.event === 'suite.completed');
  const tests = entries.filter((entry) => entry.event.startsWith('test.'));
  const passedSuites = suites.filter(
    (entry) => entry.details.status === 'passed'
  ).length;
  const failedSuites = suites.length - passedSuites;
  const counts = {
    total: tests.length,
    passed: tests.filter((entry) => entry.event === 'test.passed').length,
    failed: tests.filter((entry) => entry.event === 'test.failed').length,
    skipped: tests.filter((entry) => entry.event === 'test.skipped').length,
  };

  return {
    runId: runEnd?.runId || runStart?.runId || entries[0]?.runId || 'unknown',
    status: runEnd?.details.status || 'interrupted',
    durationMs:
      runEnd?.details.durationMs ??
      (runStart
        ? Math.max(0, Date.now() - Date.parse(runStart.timestamp))
        : null),
    suites: {
      total: suites.length,
      passed: passedSuites,
      failed: failedSuites,
    },
    tests: counts,
    failures: groupFailures(entries),
  };
}

function formatRunReport(report) {
  const failureRows = Object.entries(report.failures.byTestCaseId);
  const failureSummary =
    failureRows.length === 0
      ? 'No failed tests.'
      : failureRows
          .map(([testCaseId, count]) => `- ${testCaseId}: ${count}`)
          .join('\n');

  return [
    `# Test run ${report.runId}`,
    '',
    `- Status: ${report.status}`,
    `- Duration: ${report.durationMs ?? 'unknown'} ms`,
    `- Suites: ${report.suites.passed} passed, ${report.suites.failed} failed, ${report.suites.total} total`,
    `- Tests: ${report.tests.passed} passed, ${report.tests.failed} failed, ${report.tests.skipped} skipped, ${report.tests.total} total`,
    '',
    '## Failures by test case',
    '',
    failureSummary,
    '',
  ].join('\n');
}

function writeRunReport(report, outputDirectory) {
  fs.mkdirSync(outputDirectory, { recursive: true });
  const basePath = path.join(outputDirectory, report.runId);
  fs.writeFileSync(`${basePath}.json`, `${JSON.stringify(report, null, 2)}\n`);
  fs.writeFileSync(`${basePath}.md`, formatRunReport(report));
  return { jsonPath: `${basePath}.json`, markdownPath: `${basePath}.md` };
}

module.exports = {
  createRunReport,
  formatRunReport,
  mergeWorkerLogs,
  readLogEntries,
  writeRunReport,
};
