const trelloClient = require('../api/trelloClient');
const configuration = require('../config/configuration');
const { cleanupBoards } = require('../hooks');
const { retryTransientRequest } = require('./retry');

const testBoardName = /^SQE3 (?:BRD|DDT|TEST)-/;

function isRunOwnedBoard(board, workspaceId) {
  return (
    board?.idOrganization === workspaceId &&
    typeof board.name === 'string' &&
    testBoardName.test(board.name)
  );
}

async function getConfiguredWorkspace() {
  const workspaceId = configuration.trelloWorkspaceId?.trim();
  if (!workspaceId) {
    throw new Error(
      'TRELLO_WORKSPACE_ID must be set to an accessible Trello workspace ID'
    );
  }

  let workspace;
  try {
    ({ data: workspace } = await retryTransientRequest(() =>
      trelloClient.get(`/organizations/${encodeURIComponent(workspaceId)}`)
    ));
  } catch (error) {
    throw new Error(
      `Configured workspace ${workspaceId} is not accessible; verify TRELLO_WORKSPACE_ID and that the configured Trello account belongs to it`,
      { cause: error }
    );
  }

  if (!workspace || workspace.id !== workspaceId) {
    throw new Error(
      `Trello did not return the configured workspace ${workspaceId}; verify TRELLO_WORKSPACE_ID`
    );
  }
  if (
    typeof workspace.name !== 'string' ||
    workspace.name.trim().length === 0
  ) {
    throw new Error(
      `Configured workspace ${workspaceId} has a missing or empty name; choose an accessible Trello workspace with a non-empty name`
    );
  }

  return workspace;
}

async function getWorkspaceBoards(workspaceId) {
  const { data: boards } = await retryTransientRequest(() =>
    trelloClient.get(
      `/organizations/${encodeURIComponent(workspaceId)}/boards`,
      {
        params: {
          filter: 'all',
          fields: 'id,name,idOrganization',
        },
      }
    )
  );
  if (!Array.isArray(boards)) {
    throw new Error('Trello workspace boards response must be an array');
  }
  return boards;
}

async function captureBaselineTestBoards() {
  const workspace = await getConfiguredWorkspace();
  const boards = await getWorkspaceBoards(workspace.id);
  return {
    workspace,
    boardIds: boards
      .filter((board) => isRunOwnedBoard(board, workspace.id))
      .map((board) => board.id),
  };
}

async function verifyWorkspaceCleanliness(baselineBoardIds = []) {
  const workspace = await getConfiguredWorkspace();
  const baseline = new Set(baselineBoardIds);
  const boards = await getWorkspaceBoards(workspace.id);
  const leakedBoards = boards.filter(
    (board) => isRunOwnedBoard(board, workspace.id) && !baseline.has(board.id)
  );
  let cleanupError;

  if (leakedBoards.length > 0) {
    try {
      await cleanupBoards(leakedBoards.map((board) => board.id));
    } catch (error) {
      cleanupError = error;
    }
  }

  const remainingBoards = (await getWorkspaceBoards(workspace.id)).filter(
    (board) => isRunOwnedBoard(board, workspace.id) && !baseline.has(board.id)
  );
  if (cleanupError || remainingBoards.length > 0) {
    const errors = cleanupError ? [cleanupError] : [];
    if (remainingBoards.length > 0) {
      errors.push(
        new Error(
          `${remainingBoards.length} test-prefixed board(s) remain in the configured workspace`
        )
      );
    }
    throw new AggregateError(
      errors,
      `Workspace cleanup verification failed: ${errors.map(({ message }) => message).join('; ')}`
    );
  }

  return {
    workspace,
    preservedTestBoardCount: baseline.size,
  };
}

module.exports = {
  captureBaselineTestBoards,
  getConfiguredWorkspace,
  getWorkspaceBoards,
  isRunOwnedBoard,
  verifyWorkspaceCleanliness,
};
