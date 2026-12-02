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
  trelloWorkspaceId: 'workspace-1',
}));

const trelloClient = require('../../src/api/trelloClient');
const { testContext } = require('../../src/context/testContext');
const { cleanupTrackedResources, createTestBoard } = require('../../src/hooks');
const { runDatasetCase } = require('../../src/utils/datasets/datasetCase');

const CARD_LIMIT = 16384;
const postedTo = (url) =>
  trelloClient.post.mock.calls.find(([called]) => called === url);

beforeEach(() => {
  [trelloClient.delete, trelloClient.get, trelloClient.post].forEach((mock) =>
    mock.mockReset()
  );
  trelloClient.delete.mockResolvedValue({ data: {} });
  trelloClient.get.mockResolvedValue({ data: [] });
  trelloClient.post.mockImplementation(async (url) => {
    const bodies = {
      '/boards': { id: 'board-1', idOrganization: 'workspace-1' },
      '/boards/board-1/lists': { id: 'list-1' },
      '/cards': { id: 'card-1' },
    };
    return { status: 200, data: bodies[url] };
  });
});

afterEach(() => testContext.reset());

describe('[type:unit][area:datasets][importance:high][suite:regression][suite:cleanup] Dataset case ownership', () => {
  it('Should send a marked board name and own the created board when a boards record runs', async () => {
    const record = {
      caseId: 'BOARD-T-01',
      dataset: 'unit',
      resource: 'boards',
      preconditions: [],
      payload: {
        name: 'SQE3 DDT-BOARD-T-01',
        idOrganization: '{{workspaceId}}',
      },
    };

    const result = await runDatasetCase(record);

    const sent = postedTo('/boards')[1];
    expect(sent.name).toBe(`SQE3 DDT-BOARD-T-01 ${testContext.runMark}`);
    expect(result.payload.name).toBe(sent.name);
    expect(testContext.isOwned('boards', 'board-1')).toBe(true);
  });

  it('Should retain suite ownership when a dataset record starts', async () => {
    const suiteBoard = await createTestBoard({ name: 'Suite board' });
    const runId = testContext.runId;
    const record = {
      caseId: 'BOARD-T-02',
      dataset: 'unit',
      resource: 'boards',
      preconditions: [],
      payload: {
        name: 'SQE3 DDT-BOARD-T-02',
        idOrganization: '{{workspaceId}}',
      },
    };

    await runDatasetCase(record);

    expect(testContext.runId).toBe(runId);
    expect(testContext.datasetId).toBe('unit/BOARD-T-02');
    expect(testContext.isOwned('boards', suiteBoard.id)).toBe(true);
  });

  it('Should keep a card name at the documented limit and still clean up what it created', async () => {
    const record = {
      caseId: 'CARD-T-01',
      dataset: 'unit',
      resource: 'cards',
      preconditions: [],
      payload: { name: 'N'.repeat(CARD_LIMIT), idList: '{{listId}}' },
    };

    await runDatasetCase(record);
    await cleanupTrackedResources();

    expect(postedTo('/cards')[1].name).toHaveLength(CARD_LIMIT);
    const deleted = trelloClient.delete.mock.calls.map(([url]) => url);
    expect(deleted).toEqual(['/cards/card-1', '/boards/board-1']);
  });
});
