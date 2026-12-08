const trelloClient = require('../../../src/api/trelloClient');
const { testContext } = require('../../../src/context/testContext');

const { createTestCard } = require('../../../src/hooks');

const {
  ACCEPT_ANY_STATUS,
  CARD_SCHEMA,
  LATENCY_CEILING_MS,
  timed,
} = require('./cardsTestSupport');

function registerUpdateDeleteTests(getFixture) {
  const expectFast = (elapsedMs) => {
    expect(elapsedMs).toBeLessThanOrEqual(LATENCY_CEILING_MS);
  };

  const expectSuccess = (response) => {
    expect(response.status).toBe(200);

    expect(response.headers['content-type']).toEqual(
      expect.stringContaining('application/json')
    );
  };

  describe('[type:integration][area:cards][importance:high][suite:regression] Card update and delete operations', () => {
    describe('[type:integration][area:cards][importance:high][suite:crud] PUT /cards', () => {
      let cardToUpdate;

      beforeAll(async () => {
        cardToUpdate = await createTestCard({
          name: 'Card to update',
          listId: getFixture().list.id,
        });

        if (!cardToUpdate?.id) {
          throw new Error('Could not create the card required for CARD-03.');
        }
      });

      it('CARD-03 - updates a card successfully', async () => {
        const updatedName = testContext.markName(
          testContext.uniqueName('Updated release notes')
        );

        const updatedDesc = 'Updated description for integration testing';

        const { response, elapsedMs } = await timed('PUT /cards/{id}', () =>
          trelloClient.put(`/cards/${cardToUpdate.id}`, null, {
            params: {
              name: updatedName,
              desc: updatedDesc,
            },
          })
        );

        expectSuccess(response);
        expect(response.data).toEqual(CARD_SCHEMA);
        expect(response.data.id).toBe(cardToUpdate.id);
        expect(response.data.name).toBe(updatedName);
        expect(response.data.desc).toBe(updatedDesc);
        expectFast(elapsedMs);

        const persisted = await trelloClient.get(`/cards/${cardToUpdate.id}`);

        expect(persisted.status).toBe(200);
        expect(persisted.data.name).toBe(updatedName);
        expect(persisted.data.desc).toBe(updatedDesc);
      });
    });

    describe('[type:integration][area:cards][importance:high][suite:crud] DELETE /cards', () => {
      it('CARD-08 - deletes a card successfully', async () => {
        const cardToDelete = await createTestCard({
          name: 'Card to delete',
          listId: getFixture().list.id,
        });

        if (!cardToDelete?.id) {
          throw new Error('Could not create the card required for CARD-08.');
        }

        const { response, elapsedMs } = await timed('DELETE /cards/{id}', () =>
          trelloClient.delete(`/cards/${cardToDelete.id}`)
        );

        expectSuccess(response);
        expectFast(elapsedMs);

        const getResponse = await trelloClient.get(
          `/cards/${cardToDelete.id}`,
          ACCEPT_ANY_STATUS
        );

        expect(getResponse.status).toBe(404);
      });
    });
  });
}

module.exports = { registerUpdateDeleteTests };
