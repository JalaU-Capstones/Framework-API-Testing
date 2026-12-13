const { randomUUID } = require('node:crypto');
const {
  createBoardInWorkspace,
  runBoardLifecycle,
} = require('./boardLifecycle');
const configuration = require('../../../src/config/configuration');
const {
  LIST_SCHEMA,
  expectApiError,
  expectBoardLifecycle,
  expectJson,
  measureRequest,
  expectRunOwnedBoard,
  expectSuccess,
} = require('./boardAssertions');
const trelloClient = require('../../../src/api/trelloClient');
const {
  cleanupOwnedBoards,
  createTestBoard,
  createTestList,
} = require('../../../src/hooks');

jest.setTimeout(30000);

const ACCEPT_ANY_STATUS = { validateStatus: () => true };
const workspaceId = configuration.trelloWorkspaceId;

describe('[type:integration][area:boards][importance:high][suite:regression][suite:crud] POST /boards', () => {
  describe('[type:integration][area:boards][importance:high][suite:regression][suite:negative] BRD-07 - Create a board without name', () => {
    let response;
    beforeAll(async () => {
      response = await trelloClient.post('/boards', null, ACCEPT_ANY_STATUS);
    });
    afterAll(() => cleanupOwnedBoards([response?.data?.id]));
    it('Should return status 400 when the board name is missing', () => {
      expectApiError(response, [400]);
    });
  });

  describe('[type:integration][area:boards][importance:high][suite:regression] BRD-05 - Create a list inside a board', () => {
    let board;
    let response;
    const name = `SQE3 BRD-05 list ${randomUUID()}`;

    beforeAll(async () => {
      board = await createTestBoard({ name: `SQE3 BRD-05 ${randomUUID()}` });
      response = await measureRequest('BRD-05 POST list', () =>
        trelloClient.post(`/boards/${board.id}/lists`, null, {
          params: { name },
        })
      );
    });

    afterAll(() => cleanupOwnedBoards([board && board.id]));

    it('Should return status 200 and JSON when a valid list name is provided', () => {
      expectSuccess(response, LIST_SCHEMA);
    });

    it('Should associate the named list with the board when it is created', () => {
      expect(response.data).toMatchObject({
        name,
        idBoard: board.id,
        closed: false,
      });
    });
  });

  describe('[type:integration][area:boards][importance:high][suite:regression] BRD-01 - Create a board with valid data', () => {
    let response;
    const name = `SQE3 BRD-01 ${randomUUID()}`;

    beforeAll(async () => {
      response = await createBoardInWorkspace(name);
    });

    afterAll(() => cleanupOwnedBoards([response?.data?.id]));

    it('Should return a valid open board when valid data is provided', () => {
      expectRunOwnedBoard(response, {
        desc: '',
        closed: false,
        idOrganization: workspaceId,
      });
    });
  });
});

describe('[type:integration][area:boards][importance:high][suite:regression][suite:crud] GET /boards', () => {
  describe('[type:integration][area:boards][importance:high][suite:regression][suite:negative] BRD-08 - Get a board with a non-existent ID', () => {
    it('Should reject the lookup when the board ID does not exist', async () => {
      const response = await trelloClient.get(
        '/boards/000000000000000000000000',
        ACCEPT_ANY_STATUS
      );
      expectApiError(response, [400, 404]);
    });
  });

  describe('[type:integration][area:boards][importance:high][suite:regression][suite:negative] BRD-09 - Get a private board without authentication', () => {
    let board;
    let response;
    beforeAll(async () => {
      board = await createTestBoard({ name: `SQE3 BRD-09 ${randomUUID()}` });
      const privacy = await trelloClient.put(`/boards/${board.id}`, null, {
        params: { prefs_permissionLevel: 'private' },
      });
      expectSuccess(privacy);
      const verified = await trelloClient.get(`/boards/${board.id}`);
      expectSuccess(verified);
      expect(verified.data.prefs.permissionLevel).toBe('private');
      response = await trelloClient.get(`/boards/${board.id}`, {
        skipAuth: true,
        ...ACCEPT_ANY_STATUS,
      });
    });
    afterAll(() => cleanupOwnedBoards([board && board.id]));
    it('Should deny access when a private board is requested without credentials', () => {
      expectApiError(response, [401, 404]);
    });
  });

  describe('[type:integration][area:boards][importance:high][suite:regression] BRD-04 - Get the lists of a board', () => {
    let board;
    let list;
    let response;

    beforeAll(async () => {
      board = await createTestBoard({ name: `SQE3 BRD-04 ${randomUUID()}` });
      list = await createTestList({
        boardId: board.id,
        name: `SQE3 BRD-04 list ${randomUUID()}`,
      });
      response = await trelloClient.get(`/boards/${board.id}/lists`);
    });

    afterAll(() => cleanupOwnedBoards([board && board.id]));

    it('Should return status 200 and JSON when board lists are requested', () => {
      expectSuccess(response, expect.any(Array));
    });

    it('Should return the created list when the board has one list', () => {
      expect(response.data).toHaveLength(1);
      expect(response.data[0]).toEqual(LIST_SCHEMA);
      expect(response.data[0]).toMatchObject({
        id: list.id,
        name: list.name,
        idBoard: board.id,
      });
    });
  });

  describe('[type:integration][area:boards][importance:high][suite:regression] BRD-02 - Get an existing board by its ID', () => {
    let board;
    let response;
    const name = `SQE3 BRD-02 ${randomUUID()}`;

    beforeAll(async () => {
      board = await createTestBoard({ name });
      response = await measureRequest('BRD-02 GET board', () =>
        trelloClient.get(`/boards/${board.id}`)
      );
    });

    afterAll(() => cleanupOwnedBoards([board && board.id]));

    it('Should return the original board when its ID exists', () => {
      expectSuccess(response);
      expect(response.data).toMatchObject({
        id: board.id,
        name: board.name,
        closed: false,
      });
    });
  });
});

describe('[type:integration][area:boards][importance:high][suite:regression][suite:e2e][suite:lifecycle] BRD-10 - Board lifecycle E2E', () => {
  it('Should complete the lifecycle when valid board data is provided', async () => {
    const name = `SQE3 BRD-10 ${randomUUID()}`;
    const result = await runBoardLifecycle(name);
    expectBoardLifecycle(result, name, workspaceId);
  });
});

describe('[type:integration][area:boards][importance:high][suite:regression][suite:crud] DELETE /boards', () => {
  describe('[type:integration][area:boards][importance:high][suite:regression] BRD-06 - Delete an existing board', () => {
    let board;
    let response;
    let deleted = false;
    let lookup;
    beforeAll(async () => {
      board = await createTestBoard({ name: `SQE3 BRD-06 ${randomUUID()}` });
      response = await measureRequest('BRD-06 DELETE board', () =>
        trelloClient.delete(`/boards/${board.id}`)
      );
      deleted = response.status === 200;
      lookup = await trelloClient.get(`/boards/${board.id}`, ACCEPT_ANY_STATUS);
    });
    afterAll(() => cleanupOwnedBoards(deleted ? [] : [board && board.id]));
    it('Should return status 200 and JSON when an existing board is deleted', () => {
      expect(response.status).toBe(200);
      expectJson(response);
    });
    it('Should return status 404 when the deleted board is requested', () => {
      expectApiError(lookup, [404]);
    });
  });
});

describe('[type:integration][area:boards][importance:high][suite:regression][suite:crud] PUT /boards', () => {
  describe('[type:integration][area:boards][importance:high][suite:regression] BRD-03 - Update the name and description of a board', () => {
    let board;
    let response;
    let persisted;
    const name = `Updated QA board ${randomUUID()}`;
    const description = 'Updated board description';
    const expected = { name, desc: description };

    beforeAll(async () => {
      board = await createTestBoard({ name: `SQE3 BRD-03 ${randomUUID()}` });
      response = await measureRequest('BRD-03 PUT board', () =>
        trelloClient.put(`/boards/${board.id}`, null, { params: expected })
      );
      expectSuccess(response);
      persisted = await trelloClient.get(`/boards/${board.id}`);
    });

    afterAll(() => cleanupOwnedBoards([board && board.id]));

    it('Should return status 200 and JSON when new board values are sent', () => {
      expectSuccess(response);
    });

    it('Should return the updated board when name and description change', () => {
      expect(response.data).toMatchObject({ id: board.id, ...expected });
    });

    it('Should persist the new values when the updated board is requested', () => {
      expect(persisted.status).toBe(200);
      expect(persisted.data).toMatchObject({ id: board.id, ...expected });
    });
  });
});
require('../datasetSuite').describeDatasets(['boards']);
require('./boardAuditMembersLegacy');
require('./boardAuditPreferences');
require('./boardAuditBoundaries');
require('./boardHttpPerformanceSuite').describeBoardHttpPerformance();
