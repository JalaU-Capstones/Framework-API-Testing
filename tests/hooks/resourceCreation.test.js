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
  createTestCard,
  createTestChecklist,
  createTestLabel,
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

describe('[type:unit][area:hooks][importance:high][suite:regression][suite:lifecycle] resource creation hooks', () => {
  it('Should create a card when optional payload values are omitted', async () => {
    const labelIds = ['label-123'];

    await createTestCard({
      name: 'Hook card',
      listId: 'list-123',
      idLabels: labelIds,
    });

    expect(trelloClient.post).toHaveBeenCalledWith('/cards', null, {
      params: {
        name: expect.stringContaining('Hook card'),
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
    await createTestChecklist({
      name: 'Hook checklist',
      cardId: 'card-123',
    });

    await createTestLabel({
      name: 'Hook label',
      boardId: 'board-123',
      color: 'blue',
    });

    expect(trelloClient.post).toHaveBeenNthCalledWith(1, '/checklists', null, {
      params: {
        name: 'Hook checklist',
        idCard: 'card-123',
      },
    });

    expect(trelloClient.post).toHaveBeenNthCalledWith(2, '/labels', null, {
      params: {
        name: 'Hook label',
        idBoard: 'board-123',
        color: 'blue',
      },
    });
  });
});
