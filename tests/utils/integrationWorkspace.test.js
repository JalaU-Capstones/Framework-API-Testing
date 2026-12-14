jest.mock('../../src/api/trelloClient', () => ({
  get: jest.fn(),
}));

jest.mock('../../src/config/configuration', () => ({
  trelloWorkspaceId: 'workspace-1',
}));

const trelloClient = require('../../src/api/trelloClient');
const integrationWorkspace = require('../../src/utils/integrationWorkspace');

const { getConfiguredWorkspace } = integrationWorkspace;
const workspace = {
  id: 'workspace-1',
  name: 'sqe3grupo2',
  displayName: 'Grupo 2',
};

beforeEach(() => {
  trelloClient.get.mockReset();
  trelloClient.get.mockResolvedValue({ data: workspace });
});

describe('[type:unit][area:config][importance:high][suite:regression] Integration workspace isolation', () => {
  it('Should validate only the configured accessible workspace', async () => {
    await expect(getConfiguredWorkspace()).resolves.toEqual(workspace);
    expect(trelloClient.get).toHaveBeenCalledWith('/organizations/workspace-1');
    expect(trelloClient.get).not.toHaveBeenCalledWith(
      '/members/me/organizations'
    );
  });

  it('Should reject a workspace with a missing or blank name', async () => {
    trelloClient.get.mockResolvedValueOnce({
      data: { id: 'workspace-1', name: '   ' },
    });

    await expect(getConfiguredWorkspace()).rejects.toThrow(
      'missing or empty name'
    );
  });

  it('Should expose read-only helpers when the module is imported', () => {
    expect(Object.keys(integrationWorkspace).sort()).toEqual([
      'getConfiguredWorkspace',
      'getWorkspaceBoards',
    ]);
  });
});

test('rejects a different workspace slug even when the friendly label matches', async () => {
  trelloClient.get.mockResolvedValueOnce({
    data: {
      id: 'workspace-1',
      name: 'another-team',
      displayName: 'Grupo 2',
    },
  });
  await expect(getConfiguredWorkspace()).rejects.toThrow(/approved Grupo 2/);
});
