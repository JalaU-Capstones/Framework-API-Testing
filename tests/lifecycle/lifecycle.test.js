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
const { testContext } = require('../../src/context/testContext');
const hooks = require('../../src/hooks');

const DELETED = { data: { deleted: true } };
let sequence;

beforeEach(() => {
  jest.clearAllMocks();
  sequence = 0;
  trelloClient.delete.mockResolvedValue(DELETED);
  trelloClient.post.mockImplementation(() => {
    sequence += 1;
    const idOrganization = 'workspace-test-id';
    return Promise.resolve({ data: { id: `res-${sequence}`, idOrganization } });
  });
});

describe('[type:unit][area:lifecycle][importance:high][suite:regression] Hooks tracking in the test context', () => {
  it('Should track every resource created by the hooks', async () => {
    const board = await hooks.createTestBoard({ name: 'B' });
    const list = await hooks.createTestList({ boardId: board.id, name: 'L' });
    const card = await hooks.createTestCard({ name: 'C', listId: list.id });
    const label = await hooks.createTestLabel({ name: 'T', boardId: board.id });
    const checklist = await hooks.createTestChecklist({
      name: 'K',
      cardId: card.id,
    });

    expect(testContext.snapshot().resources).toEqual({
      boards: [board.id],
      lists: [list.id],
      cards: [card.id],
      labels: [label.id],
      checklists: [checklist.id],
    });
  });

  it('Should stop tracking a resource when its delete hook succeeds', async () => {
    const card = await hooks.createTestCard({ name: 'C', listId: 'list-1' });
    await hooks.deleteTestCard(card.id);

    expect(testContext.getResources('cards')).toEqual([]);
  });

  it('Should keep a resource tracked when its deletion fails', async () => {
    const card = await hooks.createTestCard({ name: 'C', listId: 'list-1' });
    trelloClient.delete.mockRejectedValueOnce(new Error('boom'));

    await expect(hooks.deleteTestCard(card.id)).rejects.toThrow('boom');
    expect(testContext.getResources('cards')).toEqual([card.id]);
  });

  it('Should not track a board rejected by workspace validation', async () => {
    trelloClient.post.mockResolvedValueOnce({
      data: { id: 'stray', idOrganization: 'other' },
    });

    await expect(hooks.createTestBoard({ name: 'B' })).rejects.toThrow(
      'does not belong'
    );
    expect(testContext.getResources('boards')).toEqual([]);
  });
});

describe('[type:unit][area:lifecycle][importance:high][suite:regression][suite:lifecycle] Case lifecycle', () => {
  it('Should start a case with a fresh run and dataset identity', () => {
    const previousRun = testContext.runId;
    testContext.track('boards', 'old-board');
    hooks.beginTestCase({ datasetId: 'cards-dataset' });

    expect(testContext.runId).not.toBe(previousRun);
    expect(testContext.datasetId).toBe('cards-dataset');
    expect(testContext.getResources('boards')).toEqual([]);
  });
});

describe('[type:unit][area:lifecycle][importance:high][suite:regression][suite:cleanup] Postcondition cleanup', () => {
  it('Should delete tracked resources children first and reset the context', async () => {
    const board = await hooks.createTestBoard({ name: 'B' });
    const card = await hooks.createTestCard({ name: 'C', listId: 'l' });
    const label = await hooks.createTestLabel({ name: 'T', boardId: board.id });
    const checklist = await hooks.createTestChecklist({
      name: 'K',
      cardId: card.id,
    });

    await hooks.cleanupTrackedResources();

    expect(trelloClient.delete.mock.calls.map(([url]) => url)).toEqual([
      `/checklists/${checklist.id}`,
      `/cards/${card.id}`,
      `/labels/${label.id}`,
      `/boards/${board.id}`,
    ]);
    expect(testContext.runId).toBeNull();
    expect(testContext.getResources('boards')).toEqual([]);
  });

  it('Should do nothing when no resources were created', async () => {
    await hooks.cleanupTrackedResources();

    expect(trelloClient.delete).not.toHaveBeenCalled();
  });

  it('Should ignore resources that no longer exist', async () => {
    await hooks.createTestCard({ name: 'C', listId: 'l' });
    trelloClient.delete.mockRejectedValueOnce({ response: { status: 404 } });

    await expect(hooks.cleanupTrackedResources()).resolves.toBeUndefined();
  });

  it('Should keep cleaning later types and aggregate failures', async () => {
    const card = await hooks.createTestCard({ name: 'C', listId: 'l' });
    const board = await hooks.createTestBoard({ name: 'B' });
    trelloClient.delete.mockImplementation((url) =>
      url === `/cards/${card.id}` ? Promise.reject(new Error('x')) : DELETED
    );

    await expect(hooks.cleanupTrackedResources()).rejects.toThrow(
      'Tracked resource cleanup failed'
    );
    expect(trelloClient.delete).toHaveBeenCalledWith(`/boards/${board.id}`);
    expect(testContext.getResources('cards')).toEqual([card.id]);
  });

  it('Should preserve suite resources while cleaning dataset resources', async () => {
    const suiteBoard = await hooks.createTestBoard({ name: 'Suite board' });
    const preservedResources = testContext.snapshot().resources;
    const datasetBoard = await hooks.createTestBoard({ name: 'Dataset board' });
    const list = await hooks.createTestList({
      boardId: datasetBoard.id,
      name: 'Dataset list',
    });
    const card = await hooks.createTestCard({
      name: 'Dataset card',
      listId: list.id,
    });

    await hooks.cleanupTrackedResources({
      preserveResources: preservedResources,
    });

    expect(trelloClient.delete.mock.calls.map(([url]) => url)).toEqual([
      `/cards/${card.id}`,
      `/boards/${datasetBoard.id}`,
    ]);
    expect(testContext.isOwned('boards', suiteBoard.id)).toBe(true);
    expect(testContext.getResources('lists')).toEqual([]);
    expect(testContext.getParent('lists', list.id)).toBeUndefined();

    await hooks.cleanupTrackedResources();

    expect(testContext.runId).toBeNull();
  });
});

describe('[type:unit][area:lifecycle][importance:high][suite:regression][suite:cleanup] Precondition hooks', () => {
  it('Should create a board with a list for the case', async () => {
    const { board, list } = await hooks.setupBoardWithList({});

    expect(board.id).toEqual(expect.any(String));
    expect(trelloClient.post).toHaveBeenCalledWith(
      `/boards/${board.id}/lists`,
      null,
      { params: { name: expect.stringContaining('Lista QA') } }
    );
    expect(testContext.getResources('lists')).toEqual([list.id]);
  });

  it('Should create board, list, card and checklist in order', async () => {
    const fixture = await hooks.setupChecklist();

    expect(fixture.checklist.id).toEqual(expect.any(String));
    expect(trelloClient.post.mock.calls.map(([url]) => url)).toEqual([
      '/boards',
      `/boards/${fixture.board.id}/lists`,
      '/cards',
      '/checklists',
    ]);
  });

  it('Should remove created resources when a later setup step fails', async () => {
    trelloClient.post
      .mockResolvedValueOnce({
        data: { id: 'board-1', idOrganization: 'workspace-test-id' },
      })
      .mockRejectedValueOnce(new Error('list failed'));

    await expect(hooks.setupCard()).rejects.toThrow('list failed');
    expect(trelloClient.delete).toHaveBeenCalledWith('/boards/board-1');
  });

  it('Should report setup and cleanup failures together', async () => {
    trelloClient.post
      .mockResolvedValueOnce({
        data: { id: 'board-1', idOrganization: 'workspace-test-id' },
      })
      .mockRejectedValueOnce(new Error('list failed'));
    trelloClient.delete.mockRejectedValue(new Error('cleanup failed'));

    await expect(hooks.setupBoardWithList({})).rejects.toThrow(
      'Precondition setup and cleanup failed'
    );
  });
});
