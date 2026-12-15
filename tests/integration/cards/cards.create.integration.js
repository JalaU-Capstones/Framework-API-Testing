const trelloClient = require('../../../src/api/trelloClient');
const { buildCardPayload } = require('../../../src/utils/testDataFactory');
const { testContext } = require('../../../src/context/testContext');
const { trackCreated } = require('../../../src/hooks/hookUtils');

const {
  CARD_SCHEMA,
  LATENCY_CEILING_MS,
  timed,
} = require('./cardsTestSupport');

function registerCreateTests(getFixture) {
  describe('[type:integration][area:cards][importance:high][suite:crud] POST /cards', () => {
    let response;
    let elapsedMs;
    let name;
    let desc;

    beforeAll(async () => {
      const fixture = getFixture();

      name = testContext.markName(
        testContext.uniqueName('Prepare release notes')
      );

      desc = 'Collect the changes merged during the sprint';

      const result = await timed('POST /cards', () =>
        trelloClient.post('/cards', null, {
          params: buildCardPayload({
            name,
            idList: fixture.list.id,
            description: desc,
          }),
        })
      );

      response = result.response;
      elapsedMs = result.elapsedMs;

      if (response.data?.id) {
        trackCreated('cards', response.data, name, fixture.list.id);
      }
    });

    it('CARD-01 - returns HTTP 200 with JSON', () => {
      expect(response.status).toBe(200);

      expect(response.headers['content-type']).toEqual(
        expect.stringContaining('application/json')
      );
    });

    it('CARD-01 - completes within the latency ceiling', () => {
      expect(elapsedMs).toBeLessThanOrEqual(LATENCY_CEILING_MS);
    });

    it('CARD-01 - returns the expected card schema and values', () => {
      const fixture = getFixture();

      expect(response.data).toEqual(CARD_SCHEMA);
      expect(response.data.name).toBe(name);
      expect(response.data.desc).toBe(desc);
      expect(response.data.idList).toBe(fixture.list.id);
      expect(response.data.idBoard).toBe(fixture.board.id);
      expect(response.data.closed).toBe(false);
      expect(response.data.due).toBeNull();
    });
  });
}

module.exports = { registerCreateTests };
