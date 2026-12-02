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

const {
  cleanupBoards,
  cleanupCards,
  cleanupChecklists,
  cleanupLabels,
  deleteTestBoard,
  deleteTestCard,
  deleteTestChecklist,
  deleteTestLabel,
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

describe('[type:unit][area:hooks][importance:high][suite:regression][suite:lifecycle] resource cleanup hooks', () => {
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
