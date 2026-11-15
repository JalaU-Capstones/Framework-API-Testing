const { randomUUID } = require('node:crypto');
const trelloClient = require('../../../src/api/trelloClient');
const { buildBoardPayload } = require('../../../src/utils/testDataFactory');
const {
  cleanupBoards,
  createTestBoard,
  createTestList,
} = require('../../../src/hooks');

jest.setTimeout(30000);

const BOARD_SCHEMA = expect.objectContaining({
  id: expect.stringMatching(/^[0-9a-f]{24}$/i),
  name: expect.any(String),
  desc: expect.any(String),
  closed: expect.any(Boolean),
});
const LIST_SCHEMA = expect.objectContaining({
  id: expect.stringMatching(/^[0-9a-f]{24}$/i),
  name: expect.any(String),
  idBoard: expect.stringMatching(/^[0-9a-f]{24}$/i),
  closed: expect.any(Boolean),
  pos: expect.any(Number),
});

function expectJson(response) {
  expect(response.headers['content-type']).toEqual(
    expect.stringContaining('application/json')
  );
}

describe('POST /boards', () => {
  describe('BRD-05 - Create a list inside a board', () => {
    let board;
    let response;
    const name = `SQE3 BRD-05 list ${randomUUID()}`;

    beforeAll(async () => {
      board = await createTestBoard({ name: `SQE3 BRD-05 ${randomUUID()}` });
      response = await trelloClient.post(`/boards/${board.id}/lists`, null, {
        params: { name },
      });
    });

    afterAll(() => cleanupBoards([board && board.id]));

    it('Should return status 200 and JSON when a valid list name is provided', () => {
      expect(response.status).toBe(200);
      expectJson(response);
    });

    it('Should match the list schema when a list is created', () => {
      expect(response.data).toEqual(LIST_SCHEMA);
    });

    it('Should associate the named list with the board when it is created', () => {
      expect(response.data).toMatchObject({
        name,
        idBoard: board.id,
        closed: false,
      });
    });
  });

  describe('BRD-01 - Create a board with valid data', () => {
    let response;
    let boardId;
    const name = `SQE3 BRD-01 ${randomUUID()}`;

    beforeAll(async () => {
      response = await trelloClient.post('/boards', null, {
        params: buildBoardPayload({ name }),
      });
      boardId = response.data.id;
    });

    afterAll(() => cleanupBoards([boardId]));

    it('Should return status 200 and JSON when valid board data is provided', () => {
      expect(response.status).toBe(200);
      expectJson(response);
    });

    it('Should match the board schema when a board is created', () => {
      expect(response.data).toEqual(BOARD_SCHEMA);
    });

    it('Should store the name and remain open when a board is created', () => {
      expect(response.data).toMatchObject({ name, desc: '', closed: false });
    });
  });
});

describe('GET /boards', () => {
  describe('BRD-04 - Get the lists of a board', () => {
    let board;
    let list;
    let response;

    beforeAll(async () => {
      board = await createTestBoard({ name: `SQE3 BRD-04 ${randomUUID()}` });
      list = await createTestList({ boardId: board.id, name: 'QA test list' });
      response = await trelloClient.get(`/boards/${board.id}/lists`);
    });

    afterAll(() => cleanupBoards([board && board.id]));

    it('Should return status 200 and JSON when board lists are requested', () => {
      expect(response.status).toBe(200);
      expectJson(response);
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

  describe('BRD-02 - Get an existing board by its ID', () => {
    let board;
    let response;
    const name = `SQE3 BRD-02 ${randomUUID()}`;

    beforeAll(async () => {
      board = await createTestBoard({ name });
      response = await trelloClient.get(`/boards/${board.id}`);
    });

    afterAll(() => cleanupBoards([board && board.id]));

    it('Should return status 200 and JSON when an existing board is requested', () => {
      expect(response.status).toBe(200);
      expectJson(response);
    });

    it('Should match the board schema when an existing board is requested', () => {
      expect(response.data).toEqual(BOARD_SCHEMA);
    });

    it('Should return the precondition values when the board ID exists', () => {
      expect(response.data).toMatchObject({
        id: board.id,
        name,
        closed: false,
      });
    });
  });
});

describe('PUT /boards', () => {
  describe('BRD-03 - Update the name and description of a board', () => {
    let board;
    let response;
    let persisted;
    const name = `Updated QA board ${randomUUID()}`;
    const description = 'Updated board description';

    beforeAll(async () => {
      board = await createTestBoard({ name: `SQE3 BRD-03 ${randomUUID()}` });
      response = await trelloClient.put(`/boards/${board.id}`, null, {
        params: { name, desc: description },
      });
      persisted = await trelloClient.get(`/boards/${board.id}`);
    });

    afterAll(() => cleanupBoards([board && board.id]));

    it('Should return status 200 and JSON when new board values are sent', () => {
      expect(response.status).toBe(200);
      expectJson(response);
    });

    it('Should return the updated board when name and description change', () => {
      expect(response.data).toEqual(BOARD_SCHEMA);
      expect(response.data).toMatchObject({
        id: board.id,
        name,
        desc: description,
      });
    });

    it('Should persist the new values when the updated board is requested', () => {
      expect(persisted.status).toBe(200);
      expect(persisted.data).toMatchObject({
        id: board.id,
        name,
        desc: description,
      });
    });
  });
});
