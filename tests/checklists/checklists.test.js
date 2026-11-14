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

describe('POST /checklists endpoint', () => {
  let board; // declarada afuera: todos la ven
  let response;
  beforeAll(async () => {
    board = await createTestBoard({ name: 'Board QA' }); // aquí entra el workspace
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
