const trelloClient = require('../../../src/api/trelloClient');

const {
  CARD_SCHEMA,
  LATENCY_CEILING_MS,
  timed,
} = require('./cardsTestSupport');

function registerReadTests(getFixture) {
  const expectFast = (elapsedMs) => {
    expect(elapsedMs).toBeLessThanOrEqual(LATENCY_CEILING_MS);
  };

  describe('[type:integration][area:cards][importance:high][suite:regression] Card read operations', () => {
    let card;

    beforeAll(() => {
      card = getFixture().card;

      if (!card?.id) {
        throw new Error('Cards read precondition failed: card ID is missing.');
      }
    });

    describe('GET /cards/{id}', () => {
      let response;
      let elapsedMs;

      beforeAll(async () => {
        const result = await timed('GET /cards/{id}', () =>
          trelloClient.get(`/cards/${card.id}`)
        );

        response = result.response;
        elapsedMs = result.elapsedMs;
      });

      it('CARD-02 - returns HTTP 200 with JSON', () => {
        expect(response.status).toBe(200);
        expect(response.headers['content-type']).toEqual(
          expect.stringContaining('application/json')
        );
      });

      it('CARD-02 - returns the expected card schema', () => {
        expect(response.data).toEqual(CARD_SCHEMA);
        expect(response.data.id).toBe(card.id);
        expect(response.data.idList).toBe(getFixture().list.id);
        expect(response.data.idBoard).toBe(getFixture().board.id);
      });

      it('CARD-02 - completes within the latency ceiling', () => {
        expectFast(elapsedMs);
      });
    });

    describe('GET /cards/{id}/name', () => {
      let response;
      let elapsedMs;

      beforeAll(async () => {
        const result = await timed('GET /cards/{id}/name', () =>
          trelloClient.get(`/cards/${card.id}/name`)
        );

        response = result.response;
        elapsedMs = result.elapsedMs;
      });

      it('CARD-04 - returns HTTP 200 and the card name', () => {
        expect(response.status).toBe(200);
        expect(response.data).toEqual({
          _value: card.name,
        });
      });

      it('CARD-04 - completes within the latency ceiling', () => {
        expectFast(elapsedMs);
      });
    });

    describe('GET /cards/{id}/actions', () => {
      let response;
      let elapsedMs;

      beforeAll(async () => {
        const result = await timed('GET /cards/{id}/actions', () =>
          trelloClient.get(`/cards/${card.id}/actions`, {
            params: {
              filter: 'createCard',
            },
          })
        );

        response = result.response;
        elapsedMs = result.elapsedMs;
      });

      it('CARD-05 - returns the createCard action for the fixture card', () => {
        expect(response.status).toBe(200);
        expect(Array.isArray(response.data)).toBe(true);

        const createAction = response.data.find(
          (action) => action.type === 'createCard'
        );

        expect(createAction).toBeDefined();

        expect(createAction).toEqual(
          expect.objectContaining({
            type: 'createCard',
            data: expect.objectContaining({
              card: expect.objectContaining({
                id: card.id,
                name: card.name,
              }),
              list: expect.objectContaining({
                id: getFixture().list.id,
              }),
              board: expect.objectContaining({
                id: getFixture().board.id,
              }),
            }),
          })
        );
      });

      it('CARD-05 - completes within the latency ceiling', () => {
        expectFast(elapsedMs);
      });
    });

    describe('GET /cards/{id}/board', () => {
      let response;
      let elapsedMs;

      beforeAll(async () => {
        const result = await timed('GET /cards/{id}/board', () =>
          trelloClient.get(`/cards/${card.id}/board`)
        );

        response = result.response;
        elapsedMs = result.elapsedMs;
      });

      it('CARD-06 - returns the associated board', () => {
        expect(response.status).toBe(200);
        expect(response.data.id).toBe(getFixture().board.id);
      });

      it('CARD-06 - completes within the latency ceiling', () => {
        expectFast(elapsedMs);
      });
    });

    describe('GET /cards/{id}/list', () => {
      let response;
      let elapsedMs;

      beforeAll(async () => {
        const result = await timed('GET /cards/{id}/list', () =>
          trelloClient.get(`/cards/${card.id}/list`)
        );

        response = result.response;
        elapsedMs = result.elapsedMs;
      });

      it('CARD-07 - returns the associated list', () => {
        expect(response.status).toBe(200);
        expect(response.data.id).toBe(getFixture().list.id);
      });

      it('CARD-07 - completes within the latency ceiling', () => {
        expectFast(elapsedMs);
      });
    });
  });
}

module.exports = { registerReadTests };
