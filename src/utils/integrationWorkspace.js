const trelloClient = require('../api/trelloClient');
const configuration = require('../config/configuration');
const { retryTransientRequest } = require('./retry');

// Read-only helpers. Nothing in this module deletes anything.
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

  const approvedAlias =
    workspaceId === 'sqe3grupo2' &&
    workspace?.name === 'sqe3grupo2' &&
    typeof workspace?.id === 'string' &&
    workspace.id.length > 0;
  if (!workspace || (!approvedAlias && workspace.id !== workspaceId)) {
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
  const workspaceLabel = String(workspace.displayName || workspace.name).trim();
  if (
    workspace.name !== 'sqe3grupo2' ||
    !['Grupo 2', 'sqe3grupo2'].includes(workspaceLabel)
  ) {
    throw new Error(
      'Configured workspace is not the approved Grupo 2 Lab 7 workspace'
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
          fields: 'id,name,idOrganization,closed',
        },
      }
    )
  );
  if (!Array.isArray(boards)) {
    throw new Error('Trello workspace boards response must be an array');
  }
  return boards;
}

module.exports = { getConfiguredWorkspace, getWorkspaceBoards };
