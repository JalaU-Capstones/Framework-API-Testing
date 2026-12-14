const trelloClient = require('../../../src/api/trelloClient');
const { createTestCard } = require('../../../src/hooks');
const { deletedFixture } = require('../deletedFixture');

const {
  ACCEPT_ANY_STATUS,
  MISSING_CARD_ID,
  MALFORMED_ID,
  extractErrorMessage,
  expectNotACard,
} = require('./cardsTestSupport');

const { CARD_FIXTURES } = require('./fixtures/cards.fixtures');

function registerNegativeTests(getFixture) {
  describe('[type:integration][area:cards][importance:high][suite:negative] Cards API negative tests', () => {
    test('CARD-10 - POST /cards rejects a request without idList', async () => {
      const response = await trelloClient.post('/cards', null, {
        ...ACCEPT_ANY_STATUS,
        params: CARD_FIXTURES.invalid.missingList,
      });

      expect(response.status).toBe(400);
      expect(extractErrorMessage(response.data)).toMatch(/idList/i);
      expectNotACard(response.data);
    });

    test('CARD-11 - POST /cards rejects an invalid list ID', async () => {
      const response = await trelloClient.post('/cards', null, {
        ...ACCEPT_ANY_STATUS,
        params: {
          ...CARD_FIXTURES.invalid.malformedList,
          idList: MALFORMED_ID,
        },
      });

      expect(response.status).toBe(400);
      expect(extractErrorMessage(response.data)).toMatch(/idList/i);
      expectNotACard(response.data);
    });

    test('CARD-09 - GET /cards/{id} returns 404 for a missing card', async () => {
      const response = await trelloClient.get(
        `/cards/${MISSING_CARD_ID}`,
        ACCEPT_ANY_STATUS
      );

      expect(response.status).toBe(404);
      expect(extractErrorMessage(response.data)).toMatch(/not found/i);
      expectNotACard(response.data);
    });

    test('CARD-12 - GET /cards/{id} rejects a malformed card ID', async () => {
      const response = await trelloClient.get(
        `/cards/${MALFORMED_ID}`,
        ACCEPT_ANY_STATUS
      );

      expect(response.status).toBe(400);
      expect(extractErrorMessage(response.data)).toMatch(/invalid id/i);
      expectNotACard(response.data);
    });

    test('CARD-13 - PUT /cards/{id} returns 404 for a missing card', async () => {
      const id = await deletedFixture('cards', () =>
        createTestCard({
          name: 'Deleted update fixture',
          listId: getFixture().list.id,
        })
      );
      const response = await trelloClient.put(
        `/cards/${id}`,
        CARD_FIXTURES.updated,
        ACCEPT_ANY_STATUS
      );

      expect(response.status).toBe(404);
      expect(extractErrorMessage(response.data)).toMatch(/not found/i);
      expectNotACard(response.data);
    });
  });
}

module.exports = { registerNegativeTests };
