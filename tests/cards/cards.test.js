const trelloClient = require('../../src/api/trelloClient');
const { buildCardPayload } = require('../../src/utils/testDataFactory');
const {
  cleanupBoards,
  createTestBoard,
  createTestCard,
  createTestList,
} = require('../../src/hooks');

// Devuelve la respuesta aunque Trello responda 4xx (axios lanza error por defecto)
const send = async (request) => {
  try {
    return await request();
  } catch (error) {
    if (error.response) return error.response;
    throw error;
  }
};

describe('Cards payload fixtures', () => {
  it('CARD-01 builds a Trello card payload and copies label IDs', () => {
    const labels = ['label-123'];
    const payload = buildCardPayload({
      name: 'Framework card',
      idList: 'list-123',
      description: 'Created by the card API tests',
      idLabels: labels,
    });

    expect(payload).toEqual({
      name: 'Framework card',
      desc: 'Created by the card API tests',
      idList: 'list-123',
      idLabels: ['label-123'],
    });
    expect(payload.idLabels).not.toBe(labels);
  });

  it('defaults optional descriptions and labels safely', () => {
    expect(
      buildCardPayload({ name: 'Minimal card', idList: 'list-123' })
    ).toEqual({
      name: 'Minimal card',
      desc: '',
      idList: 'list-123',
      idLabels: [],
    });
  });
});

describe('Cards API', () => {
  let boardId;
  let listId;

  beforeAll(async () => {
    const board = await createTestBoard({
      name: `QA cards board ${Date.now()}`,
      description: 'Temporary board for card API tests',
    });
    boardId = board.id;

    const list = await createTestList({ boardId, name: 'QA test list' });
    listId = list.id;
  });

  // Borrar el tablero elimina también sus listas y tarjetas
  afterAll(async () => {
    if (boardId) await cleanupBoards([boardId]);
  });

  it('CARD-01 - Should create a card when valid data is provided', async () => {
    const payload = buildCardPayload({
      name: 'QA test card',
      idList: listId,
      description: 'Descripción de prueba',
    });

    const res = await trelloClient.post('/cards', null, { params: payload });

    expect(res.status).toBe(200);
    expect(res.data.id).toEqual(expect.any(String));
    expect(res.data.name).toBe('QA test card');
    expect(res.data.idList).toBe(listId);
    expect(res.data.closed).toBe(false);
  });

  describe('with an existing card', () => {
    let card;

    beforeEach(async () => {
      card = await createTestCard({
        name: 'QA test card',
        listId,
        description: 'Descripción de prueba',
      });
    });

    it('CARD-02 - Should return the card when it is requested by its ID', async () => {
      const res = await trelloClient.get(`/cards/${card.id}`);

      expect(res.status).toBe(200);
      expect(res.data.id).toBe(card.id);
      expect(res.data.name).toBe('QA test card');
      expect(res.data.idList).toBe(listId);
    });

    it('CARD-03 - Should update the name and description when new values are sent', async () => {
      const res = await trelloClient.put(`/cards/${card.id}`, null, {
        params: {
          name: 'QA test card updated',
          desc: 'Descripcion actualizada',
        },
      });

      expect(res.status).toBe(200);
      expect(res.data.id).toBe(card.id);
      expect(res.data.name).toBe('QA test card updated');
      expect(res.data.desc).toBe('Descripcion actualizada');
    });

    it('CARD-04 - Should return a single field when a field name is requested', async () => {
      const res = await trelloClient.get(`/cards/${card.id}/name`);

      expect(res.status).toBe(200);
      expect(res.data).toHaveProperty('_value');
      expect(res.data._value).toBe('QA test card');
    });

    it('CARD-05 - Should return the card actions including its creation', async () => {
      const res = await trelloClient.get(`/cards/${card.id}/actions`, {
        params: { filter: 'all' },
      });

      expect(res.status).toBe(200);
      expect(Array.isArray(res.data)).toBe(true);
      expect(res.data.length).toBeGreaterThan(0);
      expect(res.data[0]).toHaveProperty('id');
      expect(res.data[0]).toHaveProperty('type');
      expect(res.data.map((action) => action.type)).toContain('createCard');
    });

    it('CARD-06 - Should return the board the card belongs to', async () => {
      const res = await trelloClient.get(`/cards/${card.id}/board`);

      expect(res.status).toBe(200);
      expect(res.data.id).toEqual(expect.any(String));
      expect(res.data.id).toBe(boardId);
    });

    it('CARD-07 - Should return the list the card belongs to', async () => {
      const res = await trelloClient.get(`/cards/${card.id}/list`);

      expect(res.status).toBe(200);
      expect(res.data.id).toEqual(expect.any(String));
      expect(res.data.id).toBe(listId);
    });

    it('CARD-08 - Should delete the card and make it unavailable afterwards', async () => {
      const res = await trelloClient.delete(`/cards/${card.id}`);
      expect(res.status).toBe(200);

      const check = await send(() => trelloClient.get(`/cards/${card.id}`));
      expect(check.status).toBe(404);
    });
  });

  it('CARD-09 - Should return 404 when the card ID does not exist', async () => {
    const res = await send(() =>
      trelloClient.get('/cards/64b7f0c2a1b2c3d4e5f60718')
    );

    expect(res.status).toBe(404);
    expect(String(res.data)).not.toBe('');
  });

  it('CARD-10 - Should return 400 when the list ID is missing', async () => {
    const res = await send(() =>
      trelloClient.post('/cards', null, {
        params: { name: 'QA test card sin lista' },
      })
    );

    expect(res.status).toBe(400);

    const body =
      typeof res.data === 'string' ? res.data : JSON.stringify(res.data);
    expect(body).not.toBe('');
    expect(body.toLowerCase()).toContain('idlist');
  });
});
