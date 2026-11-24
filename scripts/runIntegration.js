const { spawnSync } = require('node:child_process');
const path = require('node:path');
const {
  captureBaselineTestBoards,
  verifyWorkspaceCleanliness,
} = require('../src/utils/integrationWorkspace');

const projectRoot = path.resolve(__dirname, '..');

function writeLog(message) {
  process.stdout.write(`${message}\n`);
}

function writeError(message) {
  process.stderr.write(`${message}\n`);
}

async function main() {
  let baselineBoardIds;
  try {
    require('../tests/integration/requireTrelloCredentials');
    const baseline = await captureBaselineTestBoards();
    baselineBoardIds = baseline.boardIds;
    writeLog(
      `Workspace isolation preflight passed for ${baseline.workspace.name}; ${baselineBoardIds.length} pre-existing test-prefixed board(s) will be preserved.`
    );
  } catch (error) {
    writeError(`Integration preflight failed: ${error.message}`);
    process.exitCode = 1;
    return;
  }

  const tests = spawnSync(
    'pnpm',
    ['exec', 'jest', '--config', 'jest.integration.config.js', '--runInBand'],
    { cwd: projectRoot, stdio: 'inherit' }
  );
  const testExitCode = tests.error || tests.status === null ? 1 : tests.status;

  if (tests.error) {
    writeError(`Integration test process failed: ${tests.error.message}`);
  }

  let verificationFailed = false;
  try {
    const result = await verifyWorkspaceCleanliness(baselineBoardIds);
    writeLog(
      `Workspace cleanup verification passed: ${result.workspace.name}; 0 test boards created by this run remain; ${result.preservedTestBoardCount} pre-existing test-prefixed board(s) preserved.`
    );
  } catch (error) {
    verificationFailed = true;
    writeError(`Workspace cleanup verification failed: ${error.message}`);
  }

  process.exitCode = testExitCode || verificationFailed ? 1 : 0;
}

if (require.main === module) {
  main().catch((error) => {
    writeError(`Integration runner failed: ${error.message}`);
    process.exitCode = 1;
  });
}
