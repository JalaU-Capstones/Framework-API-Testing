jest.mock('../../src/api/trelloClient', () => ({
  delete: jest.fn(),
  get: jest.fn(),
  post: jest.fn(),
}));

jest.mock('../../src/utils/logger', () => ({
  createTestLogEntry: jest.fn((entry) => entry),
  logTestEvent: jest.fn(),
}));

jest.mock('../../src/config/configuration', () => ({
  trelloWorkspaceId: 'workspace-test-id',
}));

const trelloClient = require('../../src/api/trelloClient');
const { logTestEvent } = require('../../src/utils/logger');

const {
  createTestBoard,
  createTestList,
  getBoardLists,
} = require('../../src/hooks');

beforeEach(() => {
  jest.clearAllMocks();

  trelloClient.delete.mockResolvedValue({
    data: { deleted: true },
  });

  trelloClient.get.mockResolvedValue({
    data: [{ id: 'list-123' }],
  });

  trelloClient.post.mockResolvedValue({
    data: {
      id: 'resource-123',
      idOrganization: 'workspace-test-id',
    },
  });
});

describe('[type:unit][area:hooks][importance:high][suite:regression][suite:lifecycle] board and list hooks', () => {
  it('Should create a test board when valid fields are provided', async () => {
    const result = await createTestBoard({
      name: 'Hook board',
      description: 'Temporary test board',
    });

    expect(trelloClient.post).toHaveBeenCalledWith('/boards', null, {
      params: {
        name: expect.stringContaining('Hook board'),
        desc: 'Temporary test board',
        defaultLists: false,
        idOrganization: 'workspace-test-id',
      },
    });

    expect(result).toEqual({
      id: 'resource-123',
      idOrganization: 'workspace-test-id',
    });

    expect(logTestEvent).toHaveBeenCalledTimes(2);
  });

  it('Should reject and clean up a board returned from another workspace', async () => {
    trelloClient.post.mockResolvedValueOnce({
      data: {
        id: 'misplaced-board',
        idOrganization: 'other-workspace',
      },
    });

    await expect(createTestBoard({ name: 'Hook board' })).rejects.toThrow(
      'Created board does not belong to TRELLO_WORKSPACE_ID'
    );

    expect(trelloClient.delete).toHaveBeenCalledWith('/boards/misplaced-board');
  });

  it('Should reject a board when its name is blank', async () => {
    await expect(createTestBoard({ name: '  ' })).rejects.toThrow(
      'name must be a non-empty string'
    );

    expect(trelloClient.post).not.toHaveBeenCalled();

    expect(logTestEvent).toHaveBeenLastCalledWith(
      expect.objectContaining({
        event: 'hook.failed',
        testCaseId: 'createTestBoard',
      })
    );
  });

  it('Should create and retrieve lists when board identifiers need encoding', async () => {
    await createTestList({
      boardId: 'board/123',
      name: 'Hook list',
    });

    const lists = await getBoardLists('board/123');

    expect(trelloClient.post).toHaveBeenCalledWith(
      '/boards/board%2F123/lists',
      null,
      {
        params: {
          name: expect.stringContaining('Hook list'),
        },
      }
    );

    expect(trelloClient.get).toHaveBeenCalledWith('/boards/board%2F123/lists');
    expect(lists).toEqual([{ id: 'list-123' }]);
  });

  it('Should reject list lookup when the board identifier is empty', async () => {
    await expect(getBoardLists('')).rejects.toThrow(
      'boardId must be a non-empty string'
    );

    expect(trelloClient.get).not.toHaveBeenCalled();
  });
});
