const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

jest.mock('../../src/api/trelloClient', () => ({
  get: jest.fn(),
  delete: jest.fn(),
}));

jest.mock('../../src/config/configuration', () => ({
  trelloWorkspaceId: 'workspace-1',
}));

const trelloClient = require('../../src/api/trelloClient');
const {
  readLedger,
  recordCreated,
  startLedger,
} = require('../../src/utils/runLedger');
const {
  captureWorkspaceSnapshot,
  verifyRunCleanup,
} = require('../../src/utils/workspaceVerification');

const board = (id, name = 'Roadmap') => ({
  id,
  name,
  closed: false,
  idOrganization: 'workspace-1',
});
let directory;
let ledgerFile;
let boards;
let existing;

beforeEach(() => {
  directory = fs.mkdtempSync(path.join(os.tmpdir(), 'ledger-'));
  ledgerFile = path.join(directory, 'run.jsonl');
  startLedger(ledgerFile);
  process.env.TEST_RUN_LEDGER_FILE = ledgerFile;
  boards = [];
  existing = new Set();
  trelloClient.get.mockReset();
  trelloClient.delete.mockReset();
  trelloClient.get.mockImplementation(async (url) => {
    if (url === '/organizations/workspace-1') {
      return { data: { id: 'workspace-1', name: 'Test workspace' } };
    }
    if (url === '/organizations/workspace-1/boards') {
      return { data: boards };
    }
    const id = url.split('/').pop();
    if (id.startsWith('forbidden')) {
      throw Object.assign(new Error('forbidden'), {
        response: { status: 403 },
      });
    }
    if (existing.has(id)) {
      return { data: { id } };
    }
    throw Object.assign(new Error('not found'), { response: { status: 404 } });
  });
});

afterEach(() => {
  delete process.env.TEST_RUN_LEDGER_FILE;
  fs.rmSync(directory, { recursive: true, force: true });
});

describe('[type:unit][area:config][importance:high][suite:regression][suite:cleanup] Workspace verification', () => {
  it('Should pass when every registered resource is gone and an empty workspace stays empty', async () => {
    recordCreated('boards', 'b1', 'x');
    recordCreated('cards', 'c1', 'y');
    recordCreated('boards', 'b1', 'x');
    const snapshot = await captureWorkspaceSnapshot();

    await expect(verifyRunCleanup({ snapshot, ledgerFile })).resolves.toEqual({
      checkedResources: 2,
      preservedBoards: 0,
    });
    expect(trelloClient.get).toHaveBeenCalledWith(
      '/boards/b1',
      expect.anything()
    );
  });

  it('Should name the ID when a registered resource still exists', async () => {
    recordCreated('boards', 'b1', 'x');
    existing.add('b1');
    const snapshot = await captureWorkspaceSnapshot();

    await expect(verifyRunCleanup({ snapshot, ledgerFile })).rejects.toThrow(
      'boards b1 still exists'
    );
  });

  it('Should keep pre-existing boards intact without deleting anything', async () => {
    boards = [board('keep')];
    recordCreated('boards', 'b1', 'x');
    const snapshot = await captureWorkspaceSnapshot();

    await expect(
      verifyRunCleanup({ snapshot, ledgerFile })
    ).resolves.toMatchObject({
      preservedBoards: 1,
    });
    expect(trelloClient.delete).not.toHaveBeenCalled();
  });

  it.each([
    {
      scenario: 'missing',
      currentBoards: [],
      message: 'pre-existing board keep is missing',
    },
    {
      scenario: 'renamed',
      currentBoards: [board('keep', 'Renamed')],
      message: 'pre-existing board keep was modified',
    },
  ])(
    'Should fail when a pre-existing board is $scenario',
    async ({ currentBoards, message }) => {
      boards = [board('keep')];
      const snapshot = await captureWorkspaceSnapshot();
      boards = currentBoards;

      await expect(verifyRunCleanup({ snapshot, ledgerFile })).rejects.toThrow(
        message
      );
    }
  );

  it('Should report extra boards without deleting them when the workspace started empty', async () => {
    const snapshot = await captureWorkspaceSnapshot();
    boards = [board('stray')];

    await expect(verifyRunCleanup({ snapshot, ledgerFile })).rejects.toThrow(
      'workspace started empty but now has 1 board(s): stray'
    );
    expect(trelloClient.delete).not.toHaveBeenCalled();
  });

  it('Should fail when a registered resource cannot be verified', async () => {
    recordCreated('cards', 'forbidden-card', 'x');
    const snapshot = await captureWorkspaceSnapshot();

    await expect(verifyRunCleanup({ snapshot, ledgerFile })).rejects.toThrow(
      'cards forbidden-card could not be verified (HTTP 403)'
    );
  });

  it('Should retry transient verification failures before accepting a deleted resource', async () => {
    recordCreated('boards', 'b1', 'x');
    const snapshot = await captureWorkspaceSnapshot();
    trelloClient.get
      .mockRejectedValueOnce(
        Object.assign(new Error('socket hang up'), { code: 'ECONNRESET' })
      )
      .mockRejectedValueOnce({ response: { status: 404 } });

    await expect(
      verifyRunCleanup({ snapshot, ledgerFile })
    ).resolves.toMatchObject({ checkedResources: 1 });
    expect(trelloClient.get).toHaveBeenCalledWith('/boards/b1', {});
  });

  it('Should fail when the run ledger does not exist', async () => {
    const snapshot = await captureWorkspaceSnapshot();
    fs.rmSync(ledgerFile);

    await expect(verifyRunCleanup({ snapshot, ledgerFile })).rejects.toThrow(
      'Run ledger not found'
    );
  });
});

describe('[type:unit][area:logging][importance:medium][suite:regression] Run ledger', () => {
  it('Should ignore records when no ledger file is configured', () => {
    delete process.env.TEST_RUN_LEDGER_FILE;

    expect(recordCreated('boards', 'b1', 'x')).toBe(false);
  });

  it('Should reject a malformed ledger line when the ledger is read', () => {
    fs.writeFileSync(ledgerFile, '{"event":"created"}\n');

    expect(() => readLedger(ledgerFile)).toThrow(
      'Invalid ledger entry at line 1'
    );
  });
});
