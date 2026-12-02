const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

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

const WORKSPACE = 'workspace-test-id';
const deletedUrls = () => trelloClient.delete.mock.calls.map(([url]) => url);
let sequence;

beforeEach(() => {
  sequence = 0;
  [trelloClient.delete, trelloClient.get, trelloClient.post].forEach((mock) =>
    mock.mockReset()
  );
  trelloClient.delete.mockResolvedValue({ data: { deleted: true } });
  trelloClient.post.mockImplementation(async () => {
    sequence += 1;
    return { data: { id: `res-${sequence}`, idOrganization: WORKSPACE } };
  });
  testContext.begin({ datasetId: 'ownership' });
});

afterEach(() => testContext.reset());

function loadMark(executionId) {
  const previous = process.env.JEST_LOG_RUN_ID;
  process.env.JEST_LOG_RUN_ID = executionId;
  try {
    let mark;
    jest.isolateModules(() => {
      mark = require('../../src/context/testContext').testContext.runMark;
    });
    return mark;
  } finally {
    if (previous === undefined) {
      delete process.env.JEST_LOG_RUN_ID;
    } else {
      process.env.JEST_LOG_RUN_ID = previous;
    }
  }
}

describe('[type:unit][area:context][importance:high][suite:regression] Run mark', () => {
  it('Should append the mark once when a name is marked repeatedly', () => {
    const once = testContext.markName('SQE3 BRD-01');

    expect(once).toBe(`SQE3 BRD-01 ${testContext.runMark}`);
    expect(testContext.markName(once)).toBe(once);
    expect(testContext.ownedName('SQE3 BRD-01')).toBe(once);
  });

  it('Should leave blank and non-string names untouched when they are marked', () => {
    expect(testContext.markName('  ')).toBe('  ');
    expect(testContext.markName(undefined)).toBeUndefined();
  });

  it('Should derive a different mark when the execution ID changes', () => {
    const [first, second, again] = ['run-a', 'run-b', 'run-a'].map(loadMark);

    expect(first).toMatch(/^\[run:[0-9a-f]{8}\]$/);
    expect(second).not.toBe(first);
    expect(again).toBe(first);
  });
});

describe('[type:unit][area:lifecycle][importance:high][suite:regression][suite:cleanup] Ownership-guarded cleanup', () => {
  it('Should delete only registry boards when the cleanup receives extra IDs', async () => {
    const board = await hooks.createTestBoard({ name: 'Owned board' });
    trelloClient.get.mockResolvedValueOnce({
      status: 200,
      data: { id: 'foreign-board' },
    });

    await expect(
      hooks.cleanupOwnedBoards([board.id, 'foreign-board'])
    ).rejects.toThrow('foreign-board');

    expect(deletedUrls()).toEqual([`/boards/${board.id}`]);
  });

  it('Should accept an already-deleted board without deleting it again', async () => {
    const board = await hooks.createTestBoard({ name: 'Owned board' });
    await hooks.cleanupTrackedResources();
    const deleteCount = trelloClient.delete.mock.calls.length;
    trelloClient.get.mockResolvedValueOnce({ status: 404 });

    await hooks.cleanupOwnedBoards([board.id]);

    expect(trelloClient.delete).toHaveBeenCalledTimes(deleteCount);
  });

  it('Should never send DELETE for a board registered without proof of ownership', async () => {
    const { board } = await hooks.setupBoardWithList({});
    testContext.track('boards', 'preexisting-board');

    await expect(hooks.cleanupTrackedResources()).rejects.toThrow(
      'not deleted: boards:preexisting-board'
    );
    expect(deletedUrls()).toEqual([`/boards/${board.id}`]);
  });

  it('Should refuse a board whose name carries another execution mark', async () => {
    testContext.track('boards', 'old-board', {
      name: 'SQE3 TEST-1 [run:deadbeef]',
    });

    await expect(hooks.cleanupTrackedResources()).rejects.toThrow(
      'boards:old-board'
    );
    expect(trelloClient.delete).not.toHaveBeenCalled();
  });

  it('Should delete a board when its name carries the mark of this execution', async () => {
    testContext.track('boards', 'marked-board', {
      name: testContext.ownedName('SQE3 TEST-2'),
    });

    await hooks.cleanupTrackedResources();

    expect(deletedUrls()).toEqual(['/boards/marked-board']);
  });

  it('Should refuse every deletion when no case is active', async () => {
    testContext.reset();
    testContext.track('boards', 'late-board', {
      name: testContext.ownedName('SQE3 TEST-3'),
    });

    await expect(hooks.cleanupTrackedResources()).rejects.toThrow(
      'boards:late-board'
    );
    expect(trelloClient.delete).not.toHaveBeenCalled();
  });
});

describe('[type:unit][area:lifecycle][importance:high][suite:regression][suite:cleanup] Cleanup failure reporting', () => {
  it('Should attempt the remaining resources and name the IDs that were not deleted', async () => {
    const board = await hooks.createTestBoard({ name: 'B' });
    const card = await hooks.createTestCard({ name: 'C', listId: 'l' });
    trelloClient.delete.mockImplementation(async (url) => {
      if (url === `/cards/${card.id}`) {
        throw Object.assign(new Error('forbidden'), {
          response: { status: 403 },
        });
      }
      return { data: { deleted: true } };
    });

    const outcome = hooks.cleanupTrackedResources();

    await expect(outcome).rejects.toBeInstanceOf(AggregateError);
    await expect(outcome).rejects.toThrow(`not deleted: cards:${card.id}`);
    expect(deletedUrls()).toContain(`/boards/${board.id}`);
  });

  it('Should retain failed resources so cleanup can retry them', async () => {
    const card = await hooks.createTestCard({ name: 'C', listId: 'l' });
    trelloClient.delete.mockRejectedValue(
      Object.assign(new Error('forbidden'), { response: { status: 403 } })
    );

    await expect(hooks.cleanupTrackedResources()).rejects.toThrow(card.id);

    expect(testContext.snapshot().runId).not.toBeNull();
    expect(testContext.getResources('cards')).toEqual([card.id]);

    trelloClient.delete.mockResolvedValue({ data: { deleted: true } });
    await hooks.cleanupTrackedResources();

    expect(testContext.snapshot().runId).toBeNull();
    expect(testContext.getResources('cards')).toEqual([]);
  });
});

describe('[type:unit][area:lifecycle][importance:high][suite:regression][suite:cleanup] Partial setup and context reset', () => {
  it('Should delete only what was created when setup fails midway', async () => {
    trelloClient.post
      .mockResolvedValueOnce({
        data: { id: 'board-1', idOrganization: WORKSPACE },
      })
      .mockRejectedValueOnce(new Error('list failed'));

    await expect(hooks.setupCard()).rejects.toThrow('list failed');

    expect(deletedUrls()).toEqual(['/boards/board-1']);
    expect(testContext.getResources('boards')).toEqual([]);
  });

  it('Should forget ownership when the next case begins', async () => {
    const board = await hooks.createTestBoard({ name: 'Case one' });
    expect(testContext.isOwned('boards', board.id)).toBe(true);

    testContext.begin({ datasetId: 'next' });

    expect(testContext.isOwned('boards', board.id)).toBe(false);
    expect(testContext.getResources('boards')).toEqual([]);
  });

  it('Should record each created board in the run ledger when a ledger file is configured', async () => {
    const directory = fs.mkdtempSync(path.join(os.tmpdir(), 'ownership-'));
    const ledgerFile = path.join(directory, 'run.jsonl');
    process.env.TEST_RUN_LEDGER_FILE = ledgerFile;
    try {
      const board = await hooks.createTestBoard({ name: 'Ledger board' });
      const lines = fs
        .readFileSync(ledgerFile, 'utf8')
        .trim()
        .split('\n')
        .map((line) => JSON.parse(line));

      expect(lines).toEqual([
        {
          event: 'created',
          type: 'boards',
          id: board.id,
          name: `Ledger board ${testContext.runMark}`,
        },
      ]);
    } finally {
      delete process.env.TEST_RUN_LEDGER_FILE;
      fs.rmSync(directory, { recursive: true, force: true });
    }
  });
});
