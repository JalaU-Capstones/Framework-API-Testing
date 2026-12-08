const trelloClient = require('../api/trelloClient');
const configuration = require('../config/configuration');
const { readLedger } = require('./runLedger');
const { getWorkspaceBoards } = require('./integrationWorkspace');
const { retryTransientRequest } = require('./retry');

function summarizeBoard(board) {
  return {
    id: board.id,
    name: board.name,
    closed: board.closed,
    idOrganization: board.idOrganization,
  };
}

async function captureWorkspaceSnapshot() {
  const workspaceId = configuration.trelloWorkspaceId;

  if (!workspaceId) {
    throw new Error('Trello workspace ID is not configured');
  }

  const boards = await getWorkspaceBoards(workspaceId);

  return {
    workspaceId,
    boards: boards.map(summarizeBoard),
  };
}

async function checkRegisteredResources(resources) {
  const failures = [];
  const uniqueResources = [
    ...new Map(
      resources.map((resource) => [`${resource.type}:${resource.id}`, resource])
    ).values(),
  ];

  for (const resource of uniqueResources) {
    const endpoint = `/${resource.type}/${resource.id}`;

    try {
      await retryTransientRequest(() => trelloClient.get(endpoint, {}));
      failures.push(`${resource.type} ${resource.id} still exists`);
    } catch (error) {
      if (error.response?.status !== 404) {
        const reason = error.response?.status
          ? `HTTP ${error.response.status}`
          : error.code || 'request error';
        failures.push(
          `${resource.type} ${resource.id} could not be verified (${reason})`
        );
      }
    }
  }

  if (failures.length > 0) {
    throw new Error(failures.join('; '));
  }

  return uniqueResources.length;
}

async function verifyRunCleanup({ snapshot, ledgerFile }) {
  if (!snapshot) {
    throw new Error('Workspace snapshot is required');
  }

  const resources = readLedger(ledgerFile);
  const checkedResources = await checkRegisteredResources(resources);

  const currentBoards = await getWorkspaceBoards(snapshot.workspaceId);

  const initialBoards = new Map(
    snapshot.boards.map((board) => [board.id, board])
  );

  const currentBoardsMap = new Map(
    currentBoards.map((board) => [board.id, board])
  );

  for (const [id, initialBoard] of initialBoards) {
    const currentBoard = currentBoardsMap.get(id);

    if (!currentBoard) {
      throw new Error(`pre-existing board ${id} is missing`);
    }

    if (
      currentBoard.name !== initialBoard.name ||
      currentBoard.closed !== initialBoard.closed ||
      currentBoard.idOrganization !== initialBoard.idOrganization
    ) {
      throw new Error(`pre-existing board ${id} was modified`);
    }
  }

  const extraBoards = currentBoards.filter(
    (board) => !initialBoards.has(board.id)
  );

  if (extraBoards.length > 0) {
    if (initialBoards.size === 0) {
      throw new Error(
        `workspace started empty but now has ${extraBoards.length} board(s): ${extraBoards
          .map((board) => board.id)
          .join(', ')}`
      );
    }

    throw new Error(
      `workspace has ${extraBoards.length} unexpected board(s): ${extraBoards
        .map((board) => board.id)
        .join(', ')}`
    );
  }

  return {
    checkedResources,
    preservedBoards: initialBoards.size,
  };
}

module.exports = {
  captureWorkspaceSnapshot,
  verifyRunCleanup,
};
