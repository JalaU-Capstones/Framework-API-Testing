const { randomUUID } = require('node:crypto');
const trelloClient = require('../../../src/api/trelloClient');
const { buildBoardPayload } = require('../../../src/utils/testDataFactory');
const { cleanupBoards, createTestBoard } = require('../../../src/hooks');

jest.setTimeout(30000);

const BOARD_SCHEMA = expect.objectContaining({
  id: expect.stringMatching(/^[0-9a-f]{24}$/i),
  name: expect.any(String),
  desc: expect.any(String),
  closed: expect.any(Boolean),
});

function expectJson(response) {
  expect(response.headers['content-type']).toEqual(
    expect.stringContaining('application/json')
  );
}

describe('POST /boards', () => {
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
