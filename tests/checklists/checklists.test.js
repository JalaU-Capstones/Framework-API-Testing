const axios = require('axios');
const trelloClient = require('../../src/api/trelloClient');
const configuration = require('../../src/config/configuration');
const { buildChecklistPayload } = require('../../src/utils/testDataFactory');
const {
  cleanupBoards,
  createTestBoard,
  createTestCard,
  createTestChecklist,
  createTestList,
} = require('../../src/hooks');

// Live calls to Trello take longer than Jest's default 5 seconds.
jest.setTimeout(30000);

const TRELLO_ID_PATTERN = /^[0-9a-f]{24}$/;
const NON_EXISTENT_ID = '000000000000000000000000';

const CHECKLIST_SCHEMA = expect.objectContaining({
  id: expect.stringMatching(TRELLO_ID_PATTERN),
  name: expect.any(String),
  idBoard: expect.stringMatching(TRELLO_ID_PATTERN),
  idCard: expect.stringMatching(TRELLO_ID_PATTERN),
  pos: expect.any(Number),
  checkItems: expect.any(Array),
});

// Unit test: payload factory, no network.

describe('Checklists payload fixtures', () => {
  it('CHK-01 builds a checklist payload associated with a Trello card', () => {
    expect(
      buildChecklistPayload({
        name: 'Release checklist',
        idCard: 'card-123',
      })
    ).toEqual({
      name: 'Release checklist',
      idCard: 'card-123',
    });
  });
});

describe('CHK-01 - Create a checklist with valid data', () => {
  let board;
  let card;
  let response;

  beforeAll(async () => {
    board = await createTestBoard({ name: 'Board QA' });
    const list = await createTestList({ boardId: board.id, name: 'Lista QA' });
    card = await createTestCard({ listId: list.id, name: 'Card QA' });
    response = await trelloClient.post('/checklists', null, {
      params: buildChecklistPayload({ name: 'QA checklist', idCard: card.id }),
    });
  });

  afterAll(async () => {
    if (board) await cleanupBoards([board.id]);
  });

  it('Should return status 200 when a checklist is created with valid data', () => {
    expect(response.status).toBe(200);
  });

  it('Should return a status between 200 and 299 when a checklist is created with valid data', () => {
    const isOk = response.status >= 200 && response.status < 300;
    expect(isOk).toBeTruthy();
  });

  it('Should return a JSON response when a checklist is created with valid data', () => {
    expect(response.headers['content-type']).toEqual(
      expect.stringContaining('application/json')
    );
  });

  it('Should match the checklist schema when a checklist is created with valid data', () => {
    expect(response.data).toEqual(CHECKLIST_SCHEMA);
  });

  it('Should store the submitted name and card when a checklist is created with valid data', () => {
    expect(response.data).toMatchObject({
      name: 'QA checklist',
      idCard: card.id,
    });
  });

  it('Should return no check items when a checklist is created', () => {
    expect(response.data.checkItems).toEqual([]);
  });

  it("Should link the checklist to the card's board when a checklist is created with valid data", () => {
    expect(response.data.idBoard).toBe(board.id);
  });
});

describe('CHK-02 - Get an existing checklist by its ID', () => {
  let board;
  let card;
  let checklist;
  let response;

  beforeAll(async () => {
    board = await createTestBoard({ name: 'Board QA' });
    const list = await createTestList({ boardId: board.id, name: 'Lista QA' });
    card = await createTestCard({ listId: list.id, name: 'Card QA' });
    checklist = await createTestChecklist({
      name: 'QA test checklist Hook',
      cardId: card.id,
    });
    response = await trelloClient.get(`/checklists/${checklist.id}`);
  });

  afterAll(async () => {
    if (board) await cleanupBoards([board.id]);
  });

  it('Should return status 200 when an existing checklist is requested', () => {
    expect(response.status).toBe(200);
  });

  it('Should return a JSON response when an existing checklist is requested', () => {
    expect(response.headers['content-type']).toEqual(
      expect.stringContaining('application/json')
    );
  });

  it('Should match the checklist schema when an existing checklist is requested', () => {
    expect(response.data).toEqual(CHECKLIST_SCHEMA);
  });

  it('Should return the requested ID and name when an existing checklist is requested', () => {
    expect(response.data).toMatchObject({
      id: checklist.id,
      name: 'QA test checklist Hook',
    });
  });

  it('Should return the card and board of the precondition when an existing checklist is requested', () => {
    expect(response.data).toMatchObject({
      idCard: card.id,
      idBoard: board.id,
    });
  });

  it('Should return no check items when the checklist has no items', () => {
    expect(response.data.checkItems).toEqual([]);
  });
});

describe('CHK-03 - Update the name of an existing checklist', () => {
  let board;
  let card;
  let checklist;
  let response;
  let afterUpdate;

  beforeAll(async () => {
    board = await createTestBoard({ name: 'Board QA' });
    const list = await createTestList({ boardId: board.id, name: 'Lista QA' });
    card = await createTestCard({ listId: list.id, name: 'Card QA' });
    checklist = await createTestChecklist({
      name: 'QA test checklist Hook',
      cardId: card.id,
    });
    response = await trelloClient.put(`/checklists/${checklist.id}`, null, {
      params: { name: 'Updated QA checklist' },
    });
    afterUpdate = await trelloClient.get(`/checklists/${checklist.id}`);
  });

  afterAll(async () => {
    if (board) await cleanupBoards([board.id]);
  });

  it('Should return status 200 when the checklist name is updated', () => {
    expect(response.status).toBe(200);
  });

  it('Should return a JSON response when the checklist name is updated', () => {
    expect(response.headers['content-type']).toEqual(
      expect.stringContaining('application/json')
    );
  });

  it('Should match the checklist schema when the checklist name is updated', () => {
    expect(response.data).toEqual(CHECKLIST_SCHEMA);
  });

  it('Should return the new name for the same checklist when the checklist name is updated', () => {
    expect(response.data).toMatchObject({
      id: checklist.id,
      idCard: card.id,
      name: 'Updated QA checklist',
    });
  });

  it('Should keep the new name when the checklist is requested after the update', () => {
    expect(afterUpdate.data.name).toBe('Updated QA checklist');
  });
});

describe('CHK-04 - Get a checklist with a non-existent ID', () => {
  let response;

  beforeAll(async () => {
    response = await trelloClient.get(`/checklists/${NON_EXISTENT_ID}`, {
      validateStatus: () => true,
    });
  });

  it('Should return status 404 when the checklist ID does not exist', () => {
    expect(response.status).toBe(404);
  });

  it('Should report that the resource was not found when the checklist ID does not exist', () => {
    expect(response.data).toMatch(/the requested resource was not found/i);
  });

  it('Should not return a checklist when the checklist ID does not exist', () => {
    expect(JSON.stringify(response.data)).not.toContain('checkItems');
  });
});

describe('CHK-05 - Delete an existing checklist', () => {
  let board;
  let response;
  let afterDelete;

  beforeAll(async () => {
    board = await createTestBoard({ name: 'Board QA' });
    const list = await createTestList({ boardId: board.id, name: 'Lista QA' });
    const card = await createTestCard({ listId: list.id, name: 'Card QA' });
    const checklist = await createTestChecklist({
      name: 'QA test checklist Hook',
      cardId: card.id,
    });
    response = await trelloClient.delete(`/checklists/${checklist.id}`);
    afterDelete = await trelloClient.get(`/checklists/${checklist.id}`, {
      validateStatus: () => true,
    });
  });

  afterAll(async () => {
    if (board) await cleanupBoards([board.id]);
  });

  it('Should return status 200 when an existing checklist is deleted', () => {
    expect(response.status).toBe(200);
  });

  it('Should return a JSON response when an existing checklist is deleted', () => {
    expect(response.headers['content-type']).toEqual(
      expect.stringContaining('application/json')
    );
  });

  it('Should return an object when an existing checklist is deleted', () => {
    expect(response.data).toEqual(expect.any(Object));
  });

  it('Should return status 404 when a deleted checklist is requested', () => {
    expect(afterDelete.status).toBe(404);
  });

  it('Should not return the checklist when a deleted checklist is requested', () => {
    expect(JSON.stringify(afterDelete.data)).not.toContain('checkItems');
  });
});

describe('CHK-06 - Reject a checklist update with invalid credentials', () => {
  let board;
  let response;
  let afterAttempt;

  beforeAll(async () => {
    board = await createTestBoard({ name: 'Board QA' });
    const list = await createTestList({ boardId: board.id, name: 'Lista QA' });
    const card = await createTestCard({ listId: list.id, name: 'Card QA' });
    const checklist = await createTestChecklist({
      name: 'QA test checklist Hook',
      cardId: card.id,
    });
    // axios is used directly because trelloClient replaces the key with the
    // one from .env, so it could never send an invalid key.
    response = await axios.put(
      `${configuration.trelloBaseUrl}/checklists/${checklist.id}`,
      null,
      {
        params: {
          key: 'invalid',
          token: configuration.trelloToken,
          name: 'Invalid-credential update',
        },
        validateStatus: () => true,
      }
    );
    afterAttempt = await trelloClient.get(`/checklists/${checklist.id}`);
  });

  afterAll(async () => {
    if (board) await cleanupBoards([board.id]);
  });

  it('Should return status 401 when the API key is invalid', () => {
    expect(response.status).toBe(401);
  });

  it('Should report an invalid key when the API key is invalid', () => {
    expect(response.data).toMatch(/invalid key/i);
  });

  it('Should not return a checklist when the API key is invalid', () => {
    expect(JSON.stringify(response.data)).not.toContain('checkItems');
  });

  it('Should keep the original name when the update is rejected for an invalid key', () => {
    expect(afterAttempt.data.name).toBe('QA test checklist Hook');
  });
});

describe('CHK-07 - List the check items of a checklist without items', () => {
  let board;
  let response;

  beforeAll(async () => {
    board = await createTestBoard({ name: 'Board QA' });
    const list = await createTestList({ boardId: board.id, name: 'Lista QA' });
    const card = await createTestCard({ listId: list.id, name: 'Card QA' });
    const checklist = await createTestChecklist({
      name: 'QA test checklist Hook',
      cardId: card.id,
    });
    response = await trelloClient.get(`/checklists/${checklist.id}/checkItems`);
  });

  afterAll(async () => {
    if (board) await cleanupBoards([board.id]);
  });

  it('Should return status 200 when the check items of a checklist are requested', () => {
    expect(response.status).toBe(200);
  });

  it('Should return a JSON response when the check items of a checklist are requested', () => {
    expect(response.headers['content-type']).toEqual(
      expect.stringContaining('application/json')
    );
  });

  it('Should return an empty array when the checklist has no items', () => {
    expect(response.data).toEqual([]);
  });
});

describe('CHK-08 - Get an invalid field of a checklist', () => {
  let board;
  let response;

  beforeAll(async () => {
    board = await createTestBoard({ name: 'Board QA' });
    const list = await createTestList({ boardId: board.id, name: 'Lista QA' });
    const card = await createTestCard({ listId: list.id, name: 'Card QA' });
    const checklist = await createTestChecklist({
      name: 'QA test checklist Hook',
      cardId: card.id,
    });
    response = await trelloClient.get(
      `/checklists/${checklist.id}/invalidField`,
      { validateStatus: () => true }
    );
  });

  afterAll(async () => {
    if (board) await cleanupBoards([board.id]);
  });

  it('Should return status 404 when an invalid field is requested', () => {
    expect(response.status).toBe(404);
  });

  it('Should not return a checklist when an invalid field is requested', () => {
    expect(JSON.stringify(response.data)).not.toContain('checkItems');
  });
});

describe('CHK-09 - Create a checklist without idCard', () => {
  let response;

  beforeAll(async () => {
    response = await trelloClient.post('/checklists', null, {
      params: { name: 'Checklist without card' },
      validateStatus: () => true,
    });
  });

  it('Should return status 400 when idCard is missing', () => {
    expect(response.status).toBe(400);
  });

  it('Should explain that idCard is invalid when idCard is missing', () => {
    expect(response.data).toMatch(/idcard/i);
  });
});

describe('CHK-10 - Create a check item in a checklist', () => {
  let board;
  let checklist;
  let response;

  beforeAll(async () => {
    board = await createTestBoard({ name: 'Board QA' });
    const list = await createTestList({ boardId: board.id, name: 'Lista QA' });
    const card = await createTestCard({ listId: list.id, name: 'Card QA' });
    checklist = await createTestChecklist({
      name: 'QA test checklist Hook',
      cardId: card.id,
    });
    response = await trelloClient.post(
      `/checklists/${checklist.id}/checkItems`,
      null,
      { params: { name: 'QA item' } }
    );
  });

  afterAll(async () => {
    if (board) await cleanupBoards([board.id]);
  });

  it('Should return status 200 when a check item is created with a valid name', () => {
    expect(response.status).toBe(200);
  });

  it('Should return a JSON response when a check item is created with a valid name', () => {
    expect(response.headers['content-type']).toEqual(
      expect.stringContaining('application/json')
    );
  });

  it('Should match the check item schema when a check item is created with a valid name', () => {
    expect(response.data).toEqual(
      expect.objectContaining({
        id: expect.stringMatching(TRELLO_ID_PATTERN),
        name: expect.any(String),
        idChecklist: expect.stringMatching(TRELLO_ID_PATTERN),
        state: expect.any(String),
      })
    );
  });

  it('Should store the name in the checklist as incomplete when a check item is created', () => {
    expect(response.data).toMatchObject({
      name: 'QA item',
      idChecklist: checklist.id,
      state: 'incomplete',
    });
  });
});
