jest.mock('../../src/api/trelloClient', () => ({ post: jest.fn() }));
jest.mock('../../src/config/configuration', () => ({
  trelloWorkspaceId: 'workspace-1',
}));
jest.mock('../../src/hooks', () => ({ cleanupOwnedBoards: jest.fn() }));
jest.mock('../../src/hooks/hookUtils', () => ({ trackCreated: jest.fn() }));
jest.mock('../../src/utils/testDataFactory', () => ({
  buildBoardPayload: jest.fn(({ name }) => ({ name })),
}));
jest.mock('../../src/context/testContext', () => ({
  testContext: { markName: jest.fn((name) => `${name} [run:12345678]`) },
}));

const trelloClient = require('../../src/api/trelloClient');
const { cleanupOwnedBoards } = require('../../src/hooks');
const { trackCreated } = require('../../src/hooks/hookUtils');
const {
  createBoardInWorkspace,
} = require('../integration/boards/boardLifecycle');

describe('[type:unit][area:boards][importance:high][suite:cleanup] Board creation ownership', () => {
  it('registers and attempts owned cleanup before rejecting a foreign workspace response', async () => {
    const created = { id: 'board-1', idOrganization: 'foreign-workspace' };
    trelloClient.post.mockResolvedValue({ data: created });

    await expect(createBoardInWorkspace('audit board')).rejects.toThrow(
      'Created board is outside TRELLO_WORKSPACE_ID'
    );

    expect(trackCreated).toHaveBeenCalledWith(
      'boards',
      created,
      'audit board [run:12345678]'
    );
    expect(cleanupOwnedBoards).toHaveBeenCalledWith(['board-1']);
    expect(trackCreated.mock.invocationCallOrder[0]).toBeLessThan(
      cleanupOwnedBoards.mock.invocationCallOrder[0]
    );
  });
  it('preserves validation and cleanup failures together', async () => {
    const cleanupError = new Error('cleanup failed');
    trelloClient.post.mockResolvedValueOnce({
      data: { id: 'created-board', idOrganization: 'foreign' },
    });
    cleanupOwnedBoards.mockRejectedValueOnce(cleanupError);
    await expect(createBoardInWorkspace('audit board')).rejects.toMatchObject({
      errors: [
        expect.objectContaining({
          message: 'Created board is outside TRELLO_WORKSPACE_ID',
        }),
        cleanupError,
      ],
    });
  });
});
