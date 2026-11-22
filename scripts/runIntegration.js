const { spawnSync } = require('node:child_process');
const path = require('node:path');
const trelloClient = require('../src/api/trelloClient');
const configuration = require('../src/config/configuration');

const projectRoot = path.resolve(__dirname, '..');
const authorizedWorkspaceId = '681ccfdd90cead94ba5f912b';
const authorizedWorkspaceName = 'sqe3grupo2';
const testBoardName = /^(?:SQE3 BRD-|SQE3 DDT-|Board QA$|Labels API tests )/;

function writeLog(message) {
  process.stdout.write(`${message}\n`);
}

function writeError(message) {
  process.stderr.write(`${message}\n`);
}

async function verifyAuthorizedWorkspace() {
  if (configuration.trelloWorkspaceId !== authorizedWorkspaceId) {
    throw new Error(
      'TRELLO_WORKSPACE_ID must identify the authorized sqe3grupo2 workspace'
    );
  }

  const { data: organizations } = await trelloClient.get(
    '/members/me/organizations'
  );
  if (
    !Array.isArray(organizations) ||
    organizations.length !== 1 ||
    organizations[0].id !== authorizedWorkspaceId ||
    organizations[0].name !== authorizedWorkspaceName
  ) {
    throw new Error(
      'The Trello account must have exactly the authorized sqe3grupo2 workspace'
    );
  }

  return organizations[0];
}

async function verifyWorkspaceCleanliness() {
  const workspace = await verifyAuthorizedWorkspace();
  const { data: workspaceBoards } = await trelloClient.get(
    `/organizations/${authorizedWorkspaceId}/boards`,
    { params: { fields: 'id,name,idOrganization' } }
  );
  const { data: memberBoards } = await trelloClient.get('/members/me/boards', {
    params: { filter: 'all', fields: 'id,name,idOrganization' },
  });

  if (!Array.isArray(workspaceBoards) || !Array.isArray(memberBoards)) {
    throw new Error('Trello boards responses must be arrays');
  }

  const misplacedBoards = workspaceBoards.filter(
    (board) => board.idOrganization !== authorizedWorkspaceId
  );
  const leakedBoards = memberBoards.filter((board) =>
    testBoardName.test(board.name || '')
  );

  if (misplacedBoards.length > 0 || leakedBoards.length > 0) {
    throw new Error(
      `Workspace cleanup failed: ${misplacedBoards.length} misplaced workspace boards and ${leakedBoards.length} leaked test boards`
    );
  }

  writeLog(
    `Workspace cleanup verification passed: ${workspace.name} is the only organization; ${workspaceBoards.length} workspace boards inspected; 0 leaked test boards found.`
  );
}

async function main() {
  try {
    require('../tests/integration/requireTrelloCredentials');
    await verifyAuthorizedWorkspace();
    writeLog('Workspace isolation preflight passed.');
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
    await verifyWorkspaceCleanliness();
  } catch (error) {
    verificationFailed = true;
    writeError(`Workspace cleanup verification failed: ${error.message}`);
  }

  process.exitCode = testExitCode || verificationFailed ? 1 : 0;
}

main().catch((error) => {
  writeError(`Integration runner failed: ${error.message}`);
  process.exitCode = 1;
});
