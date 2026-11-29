jest.mock('../../src/api/trelloClient', () => ({
  get: jest.fn(),
}));

jest.mock('../../src/config/configuration', () => ({
  trelloWorkspaceId: 'workspace-1',
}));

const trelloClient = require('../../src/api/trelloClient');
const integrationWorkspace = require('../../src/utils/integrationWorkspace');

const { getConfiguredWorkspace } = integrationWorkspace;
const workspace = { id: 'workspace-1', name: 'Test workspace' };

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
