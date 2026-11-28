jest.mock('../../src/api/trelloClient', () => ({
  get: jest.fn(),
}));

jest.mock('../../src/config/configuration', () => ({
  trelloWorkspaceId: 'workspace-1',
}));

jest.mock('../../src/hooks', () => ({
  cleanupBoards: jest.fn(),
}));

const trelloClient = require('../../src/api/trelloClient');
const { cleanupBoards } = require('../../src/hooks');
const {
  captureBaselineTestBoards,
  getConfiguredWorkspace,
  verifyWorkspaceCleanliness,
} = require('../../src/utils/integrationWorkspace');

const workspace = { id: 'workspace-1', name: 'Test workspace' };
let boards;

beforeEach(() => {
  jest.clearAllMocks();
  boards = [
    {
      id: 'existing-test-board',
      idOrganization: 'workspace-1',
      name: 'SQE3 TEST-existing',
    },
    { id: 'other-board', idOrganization: 'workspace-1', name: 'Roadmap' },
    {
      id: 'other-workspace-board',
      idOrganization: 'workspace-2',
      name: 'SQE3 BRD-other',
    },
  ];
  trelloClient.get.mockImplementation((path) =>
    Promise.resolve({
      data: path.endsWith('/boards') ? boards : workspace,
    })
  );
  cleanupBoards.mockImplementation(async (ids) => {
    boards = boards.filter((board) => !ids.includes(board.id));
    return [];
  });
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

  it('Should preserve pre-existing and unrelated boards and clean only new test boards in the configured workspace', async () => {
    const baseline = await captureBaselineTestBoards();
    boards.push({
      id: 'new-test-board',
      idOrganization: 'workspace-1',
      name: 'SQE3 DDT-new',
    });

    await verifyWorkspaceCleanliness(baseline.boardIds);

    expect(baseline.boardIds).toEqual(['existing-test-board']);
    expect(cleanupBoards).toHaveBeenCalledWith(['new-test-board']);
    expect(boards.map(({ id }) => id)).toEqual([
      'existing-test-board',
      'other-board',
      'other-workspace-board',
    ]);
  });
});
