const trelloClient = require('../../../src/api/trelloClient');
const { buildCardPayload } = require('../../../src/utils/testDataFactory');
const { testContext } = require('../../../src/context/testContext');
const {
  cleanupTrackedResources,
  createTestCard,
  setupCard,
} = require('../../../src/hooks');

jest.setTimeout(30000);

const ID = /^[0-9a-f]{24}$/i;
const MISSING_CARD_ID = '000000000000000000000000';
const ACCEPT_ANY_STATUS = { validateStatus: () => true };
const CARD_SCHEMA = expect.objectContaining({
  id: expect.stringMatching(ID),
  name: expect.any(String),
  desc: expect.any(String),
  closed: expect.any(Boolean),
  idList: expect.stringMatching(ID),
  idBoard: expect.stringMatching(ID),
});

const expectJson = (response) =>
  expect(response.headers['content-type']).toEqual(
    expect.stringContaining('application/json')
  );
const expectSuccess = (response) => {
  expect(response.status).toBe(200);
  expectJson(response);
};

// Precondition shared by every case: board > list > card.
let fixture;
const cardPath = () => `/cards/${fixture.card.id}`;

beforeAll(async () => {
  fixture = await setupCard();
});

afterAll(() => cleanupTrackedResources());

describe('[type:integration][area:cards][importance:high][suite:regression][suite:crud] POST /cards', () => {
  describe('[type:integration][area:cards][importance:high][suite:regression] CARD-01 - Create a card with valid data', () => {
    let response;
    const name = testContext.uniqueName('SQE3 CARD-01');

    beforeAll(async () => {
      response = await trelloClient.post('/cards', null, {
        params: buildCardPayload({
          name,
          idList: fixture.list.id,
          description: 'Created by the card integration tests',
        }),
      });
    });

    it('Should return status 200 and JSON when a valid payload is provided', () => {
      expectSuccess(response);
    });

    it('Should return the card in the requested list when it is created', () => {
      expect(response.data).toEqual(CARD_SCHEMA);
      expect(response.data).toMatchObject({
        name,
        desc: 'Created by the card integration tests',
        idList: fixture.list.id,
        idBoard: fixture.board.id,
        closed: false,
      });
    });
  });

  describe('[type:integration][area:cards][importance:high][suite:regression][suite:negative] CARD-10 - Create a card without idList', () => {
    it('Should return status 400 when the list ID is missing', async () => {
      const response = await trelloClient.post('/cards', null, {
        params: { name: 'Card without list' },
        ...ACCEPT_ANY_STATUS,
      });

      expect(response.status).toBe(400);
      expect(JSON.stringify(response.data)).toMatch(/idlist/i);
    });
  });
});

describe('[type:integration][area:cards][importance:high][suite:regression][suite:crud] GET /cards', () => {
  describe('[type:integration][area:cards][importance:high][suite:regression] CARD-02 - Get an existing card by its ID', () => {
    it('Should return the original card when its ID exists', async () => {
      const response = await trelloClient.get(cardPath());

      expectSuccess(response);
      expect(response.data).toEqual(CARD_SCHEMA);
      expect(response.data).toMatchObject({
        id: fixture.card.id,
        name: fixture.card.name,
        idList: fixture.list.id,
        idBoard: fixture.board.id,
      });
    });
  });

  describe('[type:integration][area:cards][importance:high][suite:regression] CARD-04 - Get a single field of a card', () => {
    it('Should return only the requested name field when the field is name', async () => {
      const response = await trelloClient.get(`${cardPath()}/name`);

      expectSuccess(response);
      expect(response.data).toEqual({ _value: fixture.card.name });
    });
  });

  describe('[type:integration][area:cards][importance:high][suite:regression] CARD-05 - Get the actions of a card', () => {
    it('Should return the creation action when the card has just been created', async () => {
      const response = await trelloClient.get(`${cardPath()}/actions`, {
        params: { filter: 'all' },
      });

      expectSuccess(response);
      expect(response.data).toEqual(
        expect.arrayContaining([
          expect.objectContaining({ type: 'createCard' }),
        ])
      );
    });
  });

  describe('[type:integration][area:cards][importance:high][suite:regression] CARD-06 - Get the board of a card', () => {
    it('Should return the board that contains the card', async () => {
      const response = await trelloClient.get(`${cardPath()}/board`);

      expectSuccess(response);
      expect(response.data).toMatchObject({ id: fixture.board.id });
    });
  });

  describe('[type:integration][area:cards][importance:high][suite:regression] CARD-07 - Get the list of a card', () => {
    it('Should return the list that contains the card', async () => {
      const response = await trelloClient.get(`${cardPath()}/list`);

      expectSuccess(response);
      expect(response.data).toMatchObject({
        id: fixture.list.id,
        idBoard: fixture.board.id,
      });
    });
  });

  describe('[type:integration][area:cards][importance:high][suite:regression][suite:negative] CARD-09 - Get a card with a non-existent ID', () => {
    it('Should return status 404 and no card when the card ID does not exist', async () => {
      const response = await trelloClient.get(
        `/cards/${MISSING_CARD_ID}`,
        ACCEPT_ANY_STATUS
      );

      expect(response.status).toBe(404);
      expect(response.data).toMatch(/the requested resource was not found/i);
      expect(response.data).not.toEqual(CARD_SCHEMA);
    });
  });
});

describe('[type:integration][area:cards][importance:high][suite:regression][suite:crud] PUT /cards', () => {
  describe('[type:integration][area:cards][importance:high][suite:regression] CARD-03 - Update the name and description of a card', () => {
    let card;
    let response;
    let persisted;
    const expected = {
      name: testContext.uniqueName('SQE3 CARD-03 updated'),
      desc: 'Updated card description',
    };

    beforeAll(async () => {
      card = await createTestCard({
        name: 'CARD-03 original',
        listId: fixture.list.id,
      });
      response = await trelloClient.put(`/cards/${card.id}`, null, {
        params: expected,
      });
      persisted = await trelloClient.get(`/cards/${card.id}`);
    });

    it('Should return status 200 and JSON when new values are sent', () => {
      expectSuccess(response);
    });

    it('Should return the updated card when name and description change', () => {
      expect(response.data).toMatchObject({ id: card.id, ...expected });
    });

    it('Should persist the new values when the card is requested again', () => {
      expect(persisted.status).toBe(200);
      expect(persisted.data).toMatchObject({ id: card.id, ...expected });
    });
  });
});

describe('[type:integration][area:cards][importance:high][suite:regression][suite:crud] DELETE /cards', () => {
  describe('[type:integration][area:cards][importance:high][suite:regression] CARD-08 - Delete an existing card', () => {
    let card;
    let response;
    let lookup;

    beforeAll(async () => {
      card = await createTestCard({
        name: 'CARD-08 to delete',
        listId: fixture.list.id,
      });
      response = await trelloClient.delete(`/cards/${card.id}`);
      lookup = await trelloClient.get(`/cards/${card.id}`, ACCEPT_ANY_STATUS);
    });

    it('Should return status 200 and JSON when an existing card is deleted', () => {
      expectSuccess(response);
    });

    it('Should return status 404 when the deleted card is requested', () => {
      expect(lookup.status).toBe(404);
      expect(lookup.data).not.toEqual(CARD_SCHEMA);
    });
  });
});

require('../datasetSuite').describeDatasets(['cards']);
