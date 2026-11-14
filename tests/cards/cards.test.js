const configuration = require('../../src/config/configuration');

const hasTrelloCredentials = Boolean(
  configuration.trelloApiKey && configuration.trelloToken
);

const integrationDescribe = hasTrelloCredentials ? describe : describe.skip;

const trelloClient = require('../../src/api/trelloClient');
const {
  cleanupBoards,
  cleanupCards,
  createTestBoard,
  createTestCard,
  createTestList,
} = require('../../src/hooks');

jest.setTimeout(30000);

const CARD_NAME = 'QA test card';
const UPDATED_CARD_NAME = 'QA test card updated';
const CARD_DESCRIPTION = 'Descripcion actualizada';

const INVALID_CARD_ID = '64b7f0c2a1b2c3d4e5f60718';

let boardId;
let listId;
let cardId;

/**
 * Ejecuta una petición que esperamos que falle y devuelve
 * la respuesta HTTP de Axios.
 */
async function getErrorResponse(requestPromise) {
  try {
    await requestPromise;
    throw new Error('The request was expected to fail');
  } catch (error) {
    if (!error.response) {
      throw error;
    }

    return error.response;
  }
}

beforeAll(async () => {
  const board = await createTestBoard({
    name: 'SQE3 Cards integration tests',
    description: 'Temporary board for Cards API tests',
  });

  boardId = board.id;

  const list = await createTestList({
    boardId,
    name: 'SQE3 Cards test list',
  });

  listId = list.id;
});

afterAll(async () => {
  if (cardId) {
    await cleanupCards([cardId]);
  }

  if (boardId) {
    await cleanupBoards([boardId]);
  }
});

integrationDescribe('Cards API integration tests', () => {
  // CARD-01
  it('CARD-01 creates a card with valid data', async () => {
    const card = await createTestCard({
      name: CARD_NAME,
      listId,
    });

    cardId = card.id;

    expect(card.id).toEqual(expect.any(String));
    expect(card.id).not.toBe('');
    expect(card.name).toBe(CARD_NAME);
    expect(card.idList).toBe(listId);
    expect(card.closed).toBe(false);
  });

  // CARD-02
  it('CARD-02 retrieves a card by its ID', async () => {
    const response = await trelloClient.get(`/cards/${cardId}`);
    const card = response.data;

    expect(response.status).toBe(200);
    expect(card.id).toBe(cardId);
    expect(card.name).toBe(CARD_NAME);
    expect(card.idList).toBe(listId);
  });

  // CARD-03
  it('CARD-03 updates a card name and description', async () => {
    const response = await trelloClient.put(`/cards/${cardId}`, null, {
      params: {
        name: UPDATED_CARD_NAME,
        desc: CARD_DESCRIPTION,
      },
    });

    expect(response.status).toBe(200);
    expect(response.data.id).toBe(cardId);
    expect(response.data.name).toBe(UPDATED_CARD_NAME);
    expect(response.data.desc).toBe(CARD_DESCRIPTION);
  });

  // CARD-04
  it('CARD-04 retrieves the updated card name', async () => {
    const response = await trelloClient.get(`/cards/${cardId}/name`);

    expect(response.status).toBe(200);
    expect(response.data._value).toBe(UPDATED_CARD_NAME);
  });

  // CARD-05
  it('CARD-05 retrieves the actions associated with a card', async () => {
    const response = await trelloClient.get(`/cards/${cardId}/actions`, {
      params: {
        filter: 'all',
      },
    });

    expect(response.status).toBe(200);
    expect(Array.isArray(response.data)).toBe(true);
    expect(response.data.length).toBeGreaterThan(0);

    expect(response.data[0]).toEqual(
      expect.objectContaining({
        id: expect.any(String),
        type: expect.any(String),
      })
    );

    expect(response.data.some((action) => action.type === 'createCard')).toBe(
      true
    );
  });

  // CARD-06
  it('CARD-06 retrieves the board associated with a card', async () => {
    const response = await trelloClient.get(`/cards/${cardId}/board`);

    expect(response.status).toBe(200);
    expect(response.data.id).toBe(boardId);
  });

  // CARD-07
  it('CARD-07 retrieves the list associated with a card', async () => {
    const response = await trelloClient.get(`/cards/${cardId}/list`);

    expect(response.status).toBe(200);
    expect(response.data.id).toBe(listId);
  });

  // CARD-08
  it('CARD-08 deletes a card and verifies that it no longer exists', async () => {
    const response = await trelloClient.delete(`/cards/${cardId}`);

    expect(response.status).toBe(200);

    const deletedCardId = cardId;

    const getResponse = await getErrorResponse(
      trelloClient.get(`/cards/${deletedCardId}`)
    );

    expect(getResponse.status).toBe(404);

    // Evita intentar eliminar nuevamente la tarjeta durante la limpieza.
    cardId = null;
  });

  // CARD-09
  it('CARD-09 returns 404 when retrieving a card with an invalid ID', async () => {
    const response = await getErrorResponse(
      trelloClient.get(`/cards/${INVALID_CARD_ID}`)
    );

    expect(response.status).toBe(404);
  });

  // CARD-10
  it('CARD-10 rejects card creation when idList is missing', async () => {
    const response = await getErrorResponse(
      trelloClient.post('/cards', null, {
        params: {
          name: 'Card without list',
        },
      })
    );

    expect(response.status).toBe(400);
    expect(response.data).toBeDefined();

    const responseBody = JSON.stringify(response.data);
    expect(responseBody).toContain('idList');
  });
});
