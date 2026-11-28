const {
  createLabelTestContext,
} = require('../integration/labels/labelTestContext');

describe('[type:unit][area:context][importance:high][suite:regression] Labels integration test context', () => {
  it('uses injected hooks and cleans every tracked resource once', async () => {
    const hooks = {
      cleanupOwnedBoards: jest.fn().mockResolvedValue([]),
      cleanupLabels: jest.fn().mockResolvedValue([]),
      createTestBoard: jest
        .fn()
        .mockResolvedValue({ id: 'board-1', idOrganization: 'workspace-1' }),
      createTestLabel: jest
        .fn()
        .mockResolvedValue({ id: 'label-1', idBoard: 'board-1' }),
      deleteTestLabel: jest.fn().mockResolvedValue({ deleted: true }),
    };
    const context = createLabelTestContext(hooks);

    await context.createBoard({ name: 'Temporary board' });
    await context.createTrackedLabel('Temporary label');
    context.trackUnexpectedLabel({ data: { id: 'unexpected-label' } });
    await context.deleteTrackedLabel('label-1');
    await context.cleanup();

    expect(hooks.createTestLabel).toHaveBeenCalledWith({
      name: 'Temporary label',
      boardId: 'board-1',
      color: 'blue',
    });
    expect(hooks.cleanupLabels).toHaveBeenCalledWith(['unexpected-label']);
    expect(hooks.cleanupOwnedBoards).toHaveBeenCalledWith(['board-1']);
  });

  it('reports cleanup failures after attempting both resource cleanups', async () => {
    const hooks = {
      cleanupOwnedBoards: jest
        .fn()
        .mockRejectedValue(new Error('board cleanup')),
      cleanupLabels: jest.fn().mockRejectedValue(new Error('label cleanup')),
      createTestBoard: jest.fn().mockResolvedValue({ id: 'board-1' }),
      createTestLabel: jest.fn().mockResolvedValue({ id: 'label-1' }),
      deleteTestLabel: jest.fn(),
    };
    const context = createLabelTestContext(hooks);
    await context.createBoard({ name: 'Temporary board' });
    await context.createTrackedLabel('Temporary label');

    await expect(context.cleanup()).rejects.toMatchObject({
      message: 'Labels integration cleanup failed',
      errors: [
        expect.objectContaining({ message: 'label cleanup' }),
        expect.objectContaining({ message: 'board cleanup' }),
      ],
    });
    expect(hooks.cleanupOwnedBoards).toHaveBeenCalledTimes(1);
    expect(hooks.cleanupLabels).toHaveBeenCalledTimes(1);
  });
});
