jest.mock('../../src/hooks/hookUtils', () => ({ trackCreated: jest.fn() }));
const { trackCreated } = require('../../src/hooks/hookUtils');
const {
  createLabelTestContext,
} = require('../integration/labels/labelTestContext');

describe('[type:unit][area:context][importance:high][suite:regression] Labels integration test context', () => {
  it('Should clean tracked resources when cleanup hooks are injected', async () => {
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
    expect(trackCreated).toHaveBeenCalledWith(
      'labels',
      { id: 'unexpected-label' },
      undefined,
      'board-1'
    );
    expect(hooks.cleanupLabels).toHaveBeenCalledWith(['unexpected-label']);
    expect(hooks.cleanupOwnedBoards).toHaveBeenCalledWith(['board-1']);
  });

  it('Should report cleanup failures after attempting both resource cleanups', async () => {
    const hooks = {
      cleanupOwnedBoards: jest
        .fn()
        .mockRejectedValue(
          new Error('Board cleanup failed for 1 of 1 resources (IDs: board-1)')
        ),
      cleanupLabels: jest
        .fn()
        .mockRejectedValue(
          new Error('Label cleanup failed for 1 of 1 resources (IDs: label-1)')
        ),
      createTestBoard: jest.fn().mockResolvedValue({ id: 'board-1' }),
      createTestLabel: jest.fn().mockResolvedValue({ id: 'label-1' }),
      deleteTestLabel: jest.fn(),
    };
    const context = createLabelTestContext(hooks);
    await context.createBoard({ name: 'Temporary board' });
    await context.createTrackedLabel('Temporary label');

    await expect(context.cleanup()).rejects.toMatchObject({
      message:
        'Labels integration cleanup failed: Label cleanup failed for 1 of 1 resources (IDs: label-1); Board cleanup failed for 1 of 1 resources (IDs: board-1)',
      errors: [
        expect.objectContaining({
          message: 'Label cleanup failed for 1 of 1 resources (IDs: label-1)',
        }),
        expect.objectContaining({
          message: 'Board cleanup failed for 1 of 1 resources (IDs: board-1)',
        }),
      ],
    });
    expect(hooks.cleanupOwnedBoards).toHaveBeenCalledTimes(1);
    expect(hooks.cleanupLabels).toHaveBeenCalledTimes(1);
  });
});
