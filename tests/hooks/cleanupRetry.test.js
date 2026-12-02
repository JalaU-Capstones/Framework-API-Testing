jest.mock('../../src/api/trelloClient', () => ({
  delete: jest.fn(),
}));

jest.mock('../../src/utils/logger', () => ({
  createTestLogEntry: jest.fn((entry) => entry),
  logTestEvent: jest.fn(),
}));

jest.mock('../../src/config/configuration', () => ({
  trelloWorkspaceId: 'workspace-test-id',
}));

const trelloClient = require('../../src/api/trelloClient');
const { deleteTestBoard } = require('../../src/hooks');

describe('[type:unit][area:hooks][importance:high][suite:regression][suite:cleanup] Cleanup retry behavior', () => {
  beforeEach(() => {
    trelloClient.delete.mockReset();
    jest.useFakeTimers();
  });

  afterEach(() => jest.useRealTimers());

  it('Should retry a transient deletion failure', async () => {
    trelloClient.delete
      .mockRejectedValueOnce(
        Object.assign(new Error('socket hang up'), { code: 'ECONNRESET' })
      )
      .mockResolvedValueOnce({ data: { id: 'board-1' } });

    const outcome = deleteTestBoard('board-1');
    await jest.advanceTimersByTimeAsync(100);

    await expect(outcome).resolves.toEqual({ id: 'board-1' });
    expect(trelloClient.delete).toHaveBeenCalledTimes(2);
  });

  it('Should treat an already-deleted resource as successful cleanup', async () => {
    trelloClient.delete.mockRejectedValueOnce({ response: { status: 404 } });

    await expect(deleteTestBoard('board-1')).resolves.toBeNull();
    expect(trelloClient.delete).toHaveBeenCalledTimes(1);
  });
});
