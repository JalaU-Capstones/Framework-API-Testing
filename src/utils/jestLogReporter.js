const fs = require('node:fs');
const path = require('node:path');
const configuration = require('../config/configuration');
const { mergeWorkerLogs } = require('./logReport');
const { cleanRetainedRuns } = require('./logRetention');
const { createTestLogEntry, logTestEvent } = require('./logger');
const { createRunReport, writeRunReport } = require('./logReport');

function emit(entry) {
  logTestEvent(entry, {
    debug() {},
    info() {},
    warn() {},
    error() {},
  });
}

function testEvent(assertion) {
  if (assertion.status === 'passed') {
    return 'test.passed';
  }
  if (['pending', 'todo', 'disabled'].includes(assertion.status)) {
    return 'test.skipped';
  }
  return 'test.failed';
}

class JestLogReporter {
  onRunComplete(contexts, results) {
    void contexts;
    const logFile = process.env.JEST_LOG_FILE;
    if (!logFile || !process.env.JEST_LOG_RUN_ID) {
      throw new Error('Persistent Jest log run was not initialized');
    }

    results.testResults.forEach((suite) => {
      const suiteStatus =
        suite.testExecError || suite.numFailingTests > 0 ? 'failed' : 'passed';
      emit(
        createTestLogEntry({
          level: suiteStatus === 'failed' ? 'error' : 'info',
          event: 'suite.completed',
          testCaseId: path.relative(process.cwd(), suite.testFilePath),
          details: {
            status: suiteStatus,
            tests: suite.numTotalTests,
            passed: suite.numPassingTests,
            failed: suite.numFailingTests,
            skipped: suite.numPendingTests,
          },
        })
      );
      if (suite.testExecError && suite.numFailingTests === 0) {
        emit(
          createTestLogEntry({
            level: 'error',
            event: 'suite.failed',
            testCaseId: path.relative(process.cwd(), suite.testFilePath),
            details: { message: suite.testExecError.message },
          })
        );
      }

      suite.testResults.forEach((assertion) => {
        const event = testEvent(assertion);
        const testCaseId = [...assertion.ancestorTitles, assertion.title]
          .filter(Boolean)
          .join(' > ');
        emit(
          createTestLogEntry({
            level: event === 'test.failed' ? 'error' : 'info',
            event,
            testCaseId,
            details: {
              status: assertion.status,
              failureMessages:
                event === 'test.failed' ? assertion.failureMessages : [],
            },
          })
        );
      });
    });

    const startTime =
      Number(process.env.JEST_LOG_STARTED_AT) ||
      results.startTime ||
      Date.now();
    const failed = Boolean(
      results.runExecError ||
      results.snapshot?.failure ||
      results.numFailedTests > 0 ||
      results.numRuntimeErrorTestSuites > 0 ||
      results.testResults.some(
        (suite) => suite.testExecError || suite.numFailingTests > 0
      )
    );
    const status = results.wasInterrupted
      ? 'interrupted'
      : failed
        ? 'failed'
        : 'passed';
    emit(
      createTestLogEntry({
        level: status === 'passed' ? 'info' : 'error',
        event: 'run.completed',
        testCaseId: 'jest',
        details: {
          status,
          durationMs: Math.max(0, Date.now() - startTime),
        },
      })
    );

    const workerDirectory = process.env.JEST_LOG_WORKER_DIRECTORY;
    if (!workerDirectory) {
      throw new Error(
        'Persistent Jest worker log directory was not initialized'
      );
    }

    const entries = mergeWorkerLogs(workerDirectory, logFile);
    const report = createRunReport(entries);
    writeRunReport(report, path.resolve(configuration.testReportDirectory));
    fs.rmSync(workerDirectory, { recursive: true });
    cleanRetainedRuns(
      path.dirname(logFile),
      path.resolve(configuration.testReportDirectory),
      {
        maxAgeDays: configuration.testLogMaxAgeDays,
        maxRuns: configuration.testLogMaxRetainedRuns,
      }
    );
  }
}

module.exports = JestLogReporter;
