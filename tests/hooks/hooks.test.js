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
  cleanupBoards,
  cleanupCards,
  cleanupChecklists,
  cleanupLabels,
  createTestBoard,
  createTestCard,
  createTestChecklist,
  createTestLabel,
  createTestList,
  deleteTestBoard,
  deleteTestCard,
  deleteTestChecklist,
  deleteTestLabel,
  getBoardLists,
} = require('../../src/hooks');

beforeEach(() => {
  jest.clearAllMocks();
  trelloClient.delete.mockResolvedValue({ data: { deleted: true } });
  trelloClient.get.mockResolvedValue({ data: [{ id: 'list-123' }] });
  trelloClient.post.mockResolvedValue({
    data: { id: 'resource-123', idOrganization: 'workspace-test-id' },
  });
});

describe('[type:unit][area:hooks][importance:high][suite:regression][suite:lifecycle] shared Trello lifecycle hooks', () => {
  it('Should create a test board when valid fields are provided', async () => {
    const result = await createTestBoard({
      name: 'Hook board',
      description: 'Temporary test board',
    });

    expect(trelloClient.post).toHaveBeenCalledWith('/boards', null, {
      params: {
        name: 'Hook board',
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
      data: { id: 'misplaced-board', idOrganization: 'other-workspace' },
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
    await createTestList({ boardId: 'board/123', name: 'Hook list' });
    const lists = await getBoardLists('board/123');

    expect(trelloClient.post).toHaveBeenCalledWith(
      '/boards/board%2F123/lists',
      null,
      { params: { name: 'Hook list' } }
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

  it('Should create a card when optional payload values are omitted', async () => {
    const labelIds = ['label-123'];
    await createTestCard({
      name: 'Hook card',
      listId: 'list-123',
      idLabels: labelIds,
    });

    expect(trelloClient.post).toHaveBeenCalledWith('/cards', null, {
      params: {
        name: 'Hook card',
        desc: '',
        idList: 'list-123',
        idLabels: ['label-123'],
      },
    });
    expect(labelIds).toEqual(['label-123']);
    expect(labelIds).not.toBe(
      trelloClient.post.mock.calls[0][2].params.idLabels
    );
  });

  it('Should reject card creation when labels are not an array', async () => {
    await expect(
      createTestCard({
        name: 'Hook card',
        listId: 'list-123',
        idLabels: 'label-123',
      })
    ).rejects.toThrow('idLabels must be an array');
    expect(trelloClient.post).not.toHaveBeenCalled();
  });

  it('Should create checklists and labels when valid fields are supplied', async () => {
    await createTestChecklist({ name: 'Hook checklist', cardId: 'card-123' });
    await createTestLabel({
      name: 'Hook label',
      boardId: 'board-123',
      color: 'blue',
    });

    expect(trelloClient.post).toHaveBeenNthCalledWith(1, '/checklists', null, {
      params: { name: 'Hook checklist', idCard: 'card-123' },
    });
    expect(trelloClient.post).toHaveBeenNthCalledWith(2, '/labels', null, {
      params: { name: 'Hook label', idBoard: 'board-123', color: 'blue' },
    });
  });

  it('Should delete resources when their identifiers are valid', async () => {
    await deleteTestBoard('board-123');
    await deleteTestCard('card-123');
    await deleteTestChecklist('checklist-123');
    await deleteTestLabel('label-123');

    expect(trelloClient.delete.mock.calls).toEqual([
      ['/boards/board-123'],
      ['/cards/card-123'],
      ['/checklists/checklist-123'],
      ['/labels/label-123'],
    ]);
  });

  it('Should clean unique resources when identifier lists contain duplicates or nulls', async () => {
    const ids = ['resource-1', 'resource-1', null, 'resource-2'];

    await expect(cleanupBoards(ids)).resolves.toEqual([
      { deleted: true },
      { deleted: true },
    ]);
    await expect(cleanupCards(ids)).resolves.toHaveLength(2);
    await expect(cleanupChecklists(ids)).resolves.toHaveLength(2);
    await expect(cleanupLabels(ids)).resolves.toHaveLength(2);

    expect(trelloClient.delete).toHaveBeenCalledTimes(8);
    expect(trelloClient.delete).toHaveBeenNthCalledWith(
      1,
      '/boards/resource-1'
    );
    expect(trelloClient.delete).toHaveBeenNthCalledWith(
      2,
      '/boards/resource-2'
    );
  });

  it('Should report aggregate failures when a resource deletion fails', async () => {
    trelloClient.delete
      .mockRejectedValueOnce(new Error('Temporary API failure'))
      .mockResolvedValueOnce({ data: { deleted: true } });

    await expect(cleanupCards(['card-1', 'card-2'])).rejects.toThrow(
      'Card cleanup failed for 1 of 2 resources'
    );
    expect(trelloClient.delete).toHaveBeenCalledTimes(2);
  });

  it('Should reject cleanup and deletion when inputs are invalid', async () => {
    await expect(cleanupBoards('board-123')).rejects.toThrow(
      'Board IDs must be an array'
    );
    await expect(cleanupLabels([''])).rejects.toThrow(
      'Label ID must be a non-empty string'
    );
    await expect(deleteTestChecklist('')).rejects.toThrow(
      'checklistId must be a non-empty string'
    );
    expect(trelloClient.delete).not.toHaveBeenCalled();
  });
});
