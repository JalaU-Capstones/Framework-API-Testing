const { buildChecklistPayload } = require('../../src/utils/testDataFactory');
const trelloClient = require('../../src/api/trelloClient');
const {
  createTestBoard,
  createTestList,
  createTestCard,
  cleanupBoards,
} = require('../../src/hooks');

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

describe('POST /checklists endpoint - status 200', () => {
  let board; // declarada afuera: todos la ven
  let response;
  beforeAll(async () => {
    board = await createTestBoard({ name: 'Board QA' });
    const list = await createTestList({ boardId: board.id, name: 'Lista QA' });
    const card = await createTestCard({ listId: list.id, name: 'Card QA' });
    response = await trelloClient.post('/checklists', null, {
      params: buildChecklistPayload({ name: 'Checklist QA', idCard: card.id }),
    });
  });

  afterAll(async () => {
    await cleanupBoards([board.id]);
  });

  it('Should return status 200 when a checklist is created with valid data', () => {
    expect(response.status).toBe(200);
  });
});

describe('POST /checklists endpoint - status 2XX', () => {
  let board; // declarada afuera: todos la ven
  let response;
  beforeAll(async () => {
    board = await createTestBoard({ name: 'Board QA' });
    const list = await createTestList({ boardId: board.id, name: 'Lista QA' });
    const card = await createTestCard({ listId: list.id, name: 'Card QA' });
    response = await trelloClient.post('/checklists', null, {
      params: buildChecklistPayload({ name: 'Checklist QA', idCard: card.id }),
    });
  });

  afterAll(async () => {
    await cleanupBoards([board.id]);
  });

  it('Should return status between 200 to 299 when a checklist is created with valid data', () => {
    const isOk = response.status >= 200 && response.status < 300;
    expect(isOk).toBeTruthy();
  });
});

describe('POST /checklists endpoint - response format', () => {
  let board; // declarada afuera: todos la ven
  let response;
  beforeAll(async () => {
    board = await createTestBoard({ name: 'Board QA' });
    const list = await createTestList({ boardId: board.id, name: 'Lista QA' });
    const card = await createTestCard({ listId: list.id, name: 'Card QA' });
    response = await trelloClient.post('/checklists', null, {
      params: buildChecklistPayload({ name: 'Checklist QA', idCard: card.id }),
    });
  });

  afterAll(async () => {
    await cleanupBoards([board.id]);
  });

  it('Should return response with format JSON when a checklist is created with valid data', () => {
    expect(response.headers['content-type']).toEqual(
      expect.stringContaining('application/json')
    );
  });
});

describe('POST /checklists endpoint - response schema', () => {
  let board; // declarada afuera: todos la ven
  let response;
  beforeAll(async () => {
    board = await createTestBoard({ name: 'Board QA' });
    const list = await createTestList({ boardId: board.id, name: 'Lista QA' });
    const card = await createTestCard({ listId: list.id, name: 'Card QA' });
    response = await trelloClient.post('/checklists', null, {
      params: buildChecklistPayload({ name: 'Checklist QA', idCard: card.id }),
    });
  });

  afterAll(async () => {
    await cleanupBoards([board.id]);
  });

  it('Should match the checklist schema when a checklist is created with valid data', () => {
    expect(response.data).toEqual(
      expect.objectContaining({
        id: expect.stringMatching(/^[0-9a-f]{24}$/),
        name: expect.any(String),
        idCard: expect.stringMatching(/^[0-9a-f]{24}$/),
        idBoard: expect.stringMatching(/^[0-9a-f]{24}$/),
        pos: expect.any(Number),
        checkItems: expect.any(Array),
      })
    );
  });
});

describe('POST /checklists endpoint - content', () => {
  let board; // declarada afuera: todos la ven
  let response;
  let card;
  beforeAll(async () => {
    board = await createTestBoard({ name: 'Board QA' });
    const list = await createTestList({ boardId: board.id, name: 'Lista QA' });
    card = await createTestCard({ listId: list.id, name: 'Card QA' });
    response = await trelloClient.post('/checklists', null, {
      params: buildChecklistPayload({ name: 'Checklist QA', idCard: card.id }),
    });
  });

  afterAll(async () => {
    await cleanupBoards([board.id]);
  });

  it('Should store the submitted name and cardID when a chacklist is created', () => {
    expect(response.data).toMatchObject({
      name: 'Checklist QA',
      idCard: card.id,
      checkItems: [],
    });
  });
});
