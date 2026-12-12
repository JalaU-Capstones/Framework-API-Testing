const { spawnSync } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');
const { startLedger } = require('../src/utils/runLedger');
const { getConfiguredWorkspace } = require('../src/utils/integrationWorkspace');
const {
  captureWorkspaceSnapshot,
  verifyRunCleanup,
} = require('../src/utils/workspaceVerification');

const projectRoot = path.resolve(__dirname, '..');

function writeLog(message) {
  process.stdout.write(`${message}\n`);
}

function writeError(message) {
  process.stderr.write(`${message}\n`);
}

function getTestArguments(argumentsList) {
  if (argumentsList.length === 0) return [];
  if (argumentsList.length === 2 && argumentsList[0] === '--testNamePattern') {
    return argumentsList;
  }
  if (/^--testNamePattern=.+$/.test(argumentsList[0])) {
    return argumentsList;
  }
  if (
    argumentsList.length === 4 &&
    argumentsList[0] === '--testNamePattern' &&
    argumentsList[2] === '--delay-ms'
  ) {
    if (!/^\d+$/.test(argumentsList[3])) return null;
    return argumentsList;
  }
  return null;
}

async function main() {
  const testArguments = getTestArguments(process.argv.slice(2));
  if (!testArguments) {
    writeError(
      'The safe integration runner accepts only the --testNamePattern filter.'
    );
    process.exitCode = 2;
    return;
  }
  const delayIndex = testArguments.indexOf('--delay-ms');
  if (delayIndex >= 0) {
    process.env.TEST_STEP_DELAY_MS = testArguments[delayIndex + 1];
  }

  // Read-only baseline: it is only compared afterwards, never used to delete.
  // The ledger lives in a subdirectory so log retention never reads it.
  const ledgerFile = path.join(
    projectRoot,
    'reports',
    'logs',
    '.ownership',
    `${Date.now()}-${process.pid}.jsonl`
  );
  let snapshot;
  try {
    const preflight = require('../tests/integration/requireTrelloCredentials');
    if (!preflight.mockMode) {
      await getConfiguredWorkspace();
      snapshot = await captureWorkspaceSnapshot();
    }
    startLedger(ledgerFile);
    if (snapshot) {
      writeLog(
        `Workspace isolation preflight passed; ${snapshot.boards.length} pre-existing board(s) will be preserved untouched.`
      );
    } else {
      writeLog('Mock integration mode: live workspace snapshot skipped.');
    }
  } catch (error) {
    writeError(`Integration preflight failed: ${error.message}`);
    process.exitCode = 1;
    return;
  }

  const pnpmCommand = process.platform === 'win32' ? 'pnpm.cmd' : 'pnpm';

  const tests = spawnSync(
    pnpmCommand,
    [
      'exec',
      'jest',
      '--config',
      'jest.integration.config.js',
      '--runInBand',
      ...testArguments.filter(
        (argument, index) =>
          argument !== '--delay-ms' && testArguments[index - 1] !== '--delay-ms'
      ),
    ],
    {
      cwd: projectRoot,
      stdio: 'inherit',
      env: { ...process.env, TEST_RUN_LEDGER_FILE: ledgerFile },
      shell: process.platform === 'win32',
    }
  );

  const testExitCode = tests.error || tests.status === null ? 1 : tests.status;

  if (tests.error) {
    writeError(`Integration test process failed: ${tests.error.message}`);
  }

  let verificationFailed = false;
  if (snapshot) {
    try {
      const result = await verifyRunCleanup({ snapshot, ledgerFile });
      writeLog(
        `Workspace verification passed: ${result.checkedResources} registered resource(s) are gone; ${result.preservedBoards} pre-existing board(s) intact.`
      );
      fs.rmSync(ledgerFile, { force: true });
    } catch (error) {
      verificationFailed = true;
      writeError(`${error.message}\nLedger kept at ${ledgerFile}`);
    }
  } else {
    fs.rmSync(ledgerFile, { force: true });
  }

  process.exitCode = testExitCode || verificationFailed ? 1 : 0;
}

if (require.main === module) {
  main().catch((error) => {
    writeError(`Integration runner failed: ${error.message}`);
    process.exitCode = 1;
  });
}

module.exports = { getTestArguments };
