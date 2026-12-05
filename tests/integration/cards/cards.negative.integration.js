const trelloClient = require('../../../src/api/trelloClient');

const {
  ACCEPT_ANY_STATUS,
  MISSING_CARD_ID,
  MALFORMED_ID,
} = require('./cardsTestSupport');

const { CARD_FIXTURES } = require('./fixtures/cards.fixtures');

function registerNegativeTests() {
  describe('[type:integration][area:cards][importance:high][suite:negative] Cards API negative tests', () => {
    test('CARD-10 - POST /cards rejects a request without idList', async () => {
      const response = await trelloClient.post(
        '/cards',
        CARD_FIXTURES.invalid.missingList,
        ACCEPT_ANY_STATUS
      );

      expect(response.status).toBe(400);
      expect(response.data).toBeDefined();
    });

    test('CARD-11 - POST /cards rejects an invalid list ID', async () => {
      const response = await trelloClient.post(
        '/cards',
        {
          ...CARD_FIXTURES.invalid.malformedList,
          idList: MALFORMED_ID,
        },
        ACCEPT_ANY_STATUS
      );

      expect(response.status).toBe(400);
      expect(response.data).toBeDefined();
    });

    test('CARD-09 - GET /cards/{id} returns 404 for a missing card', async () => {
      const response = await trelloClient.get(
        `/cards/${MISSING_CARD_ID}`,
        ACCEPT_ANY_STATUS
      );

      expect(response.status).toBe(404);
      expect(response.data).toBeDefined();
    });

    test('CARD-12 - GET /cards/{id} rejects a malformed card ID', async () => {
      const response = await trelloClient.get(
        `/cards/${MALFORMED_ID}`,
        ACCEPT_ANY_STATUS
      );

      expect(response.status).toBe(400);
      expect(response.data).toBeDefined();
    });

    test('CARD-13 - PUT /cards/{id} returns 404 for a missing card', async () => {
      const response = await trelloClient.put(
        `/cards/${MISSING_CARD_ID}`,
        CARD_FIXTURES.updated,
        ACCEPT_ANY_STATUS
      );

      expect(response.status).toBe(404);
      expect(response.data).toBeDefined();
    });
  });
}

module.exports = { registerNegativeTests };
