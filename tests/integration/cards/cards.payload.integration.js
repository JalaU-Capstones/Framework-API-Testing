const trelloClient = require('../../../src/api/trelloClient');
const cardService = require('../../../src/cards/cardService');
const { testContext } = require('../../../src/context/testContext');
const { responsePayloadBytes } = require('../../../src/utils/latencyMetrics');
const { createCardsScopeEnvironment } = require('./cardsScopeEnvironment');
const { createCardsPayloadMockServer } = require('./cardsPayloadMockServer');
const {
  LATENCY_CEILING_MS,
  extractErrorMessage,
  timed,
} = require('./cardsTestSupport');

// Trello limits card descriptions to 16,384 characters.
const DESC_BANDS = [
  ['small', 100],
  ['medium', 4000],
  ['large', 16000],
];
const bytesOf = (response) => responsePayloadBytes(response.data);

function describeCardsPayload() {
  describe('[type:integration][area:cards][importance:medium][suite:performance] Cards payload bands and bounded collections', () => {
    const scope = createCardsScopeEnvironment({
      createServer: createCardsPayloadMockServer,
    });
    const createdIds = [];

    beforeAll(scope.setup);
    afterAll(scope.teardown);

    afterEach(async () => {
      while (createdIds.length > 0) {
        await cardService.deleteCard(createdIds.pop());
      }
    });

    async function createWithDesc(label, length) {
      const name = testContext.markName(testContext.uniqueName(label));
      const response = await trelloClient.post('/cards', {
        name,
        idList: scope.env.listA,
        desc: 'd'.repeat(length),
      });
      createdIds.push(response.data.id);
      if (!scope.mockMode) testContext.track('cards', response.data.id, name);
      return response.data;
    }

    it('CARD-29 - payload grows with description size within the latency ceiling', async () => {
      const sizes = [];
      for (const [band, length] of DESC_BANDS) {
        const card = await createWithDesc(`Payload ${band}`, length);
        const { response, elapsedMs } = await timed(
          `GET /cards/{id} (${band})`,
          () => trelloClient.get(`/cards/${card.id}`)
        );
        expect(response.status).toBe(200);
        expect(response.data.desc).toHaveLength(length);
        expect(elapsedMs).toBeLessThanOrEqual(LATENCY_CEILING_MS);
        sizes.push({ band, bytes: bytesOf(response), elapsedMs });
      }
      process.stdout.write(`[cards payload] ${JSON.stringify(sizes)}\n`);

      expect(sizes[1].bytes).toBeGreaterThan(sizes[0].bytes);
      expect(sizes[2].bytes).toBeGreaterThan(sizes[1].bytes);
      expect(sizes[2].bytes).toBeGreaterThanOrEqual(16000);
    });

    it('CARD-30 - fields filter and nested query change the response size', async () => {
      const card = await createWithDesc('Payload nested', 4000);
      const read = (params) =>
        trelloClient.get(`/cards/${card.id}`, { params });
      const narrow = await read({ fields: 'name' });
      const full = await read({});
      const nested = await read({ attachments: true, members: true });

      expect(Object.keys(narrow.data).sort()).toEqual(['id', 'name']);
      expect(bytesOf(narrow)).toBeLessThan(bytesOf(full));
      expect(bytesOf(nested)).toBeGreaterThan(bytesOf(full));
      expect(Array.isArray(nested.data.attachments)).toBe(true);
      expect(Array.isArray(nested.data.members)).toBe(true);
    });

    it('CARD-31 - a bounded collection returns fewer cards and bytes', async () => {
      for (let index = 0; index < 3; index += 1) {
        await createWithDesc(`Bounded ${index}`, 500);
      }
      const read = (limit) =>
        trelloClient.get(`/boards/${scope.env.boardA}/cards`, {
          params: { limit },
        });
      const one = await read(1);
      const three = await read(3);

      expect(one.data).toHaveLength(1);
      expect(three.data).toHaveLength(3);
      expect(bytesOf(three)).toBeGreaterThan(bytesOf(one));
    });

    (scope.mockMode ? it : it.skip)(
      'CARD-32 - reports API_TOO_MANY_CARDS_REQUESTED for an unbounded huge collection',
      async () => {
        const { stats } = scope.server;
        stats.fillerCount = 1001;
        try {
          const path = `/boards/${scope.env.boardA}/cards`;
          const rejected = await trelloClient.get(path);
          const bounded = await trelloClient.get(path, {
            params: { limit: 50 },
          });

          expect(rejected.status).toBe(400);
          expect(extractErrorMessage(rejected.data)).toMatch(
            /API_TOO_MANY_CARDS_REQUESTED/
          );
          expect(bounded.status).toBe(200);
          expect(bounded.data).toHaveLength(50);
        } finally {
          stats.fillerCount = 0;
        }
      }
    );

    (scope.mockMode ? it : it.skip)(
      'CARD-33 - a 429 is returned after exactly one outbound attempt',
      async () => {
        const { stats } = scope.server;
        const created = await createWithDesc('Rate limit', 10);

        stats.hits = 0;
        stats.rateLimitNext = 1;
        const limited = await cardService.getCard(created.id);
        expect(limited.status).toBe(429);
        expect(stats.hits).toBe(1);

        const recovered = await cardService.getCard(created.id);
        expect(recovered.status).toBe(200);
        expect(stats.hits).toBe(2);

        const before = stats.cardCount();
        stats.rateLimitNext = 1;
        const rejectedCreate = await cardService.createCard({
          name: 'Never created',
          idList: scope.env.listA,
        });
        expect(rejectedCreate.status).toBe(429);
        expect(stats.cardCount()).toBe(before);
      }
    );
  });
}

module.exports = { describeCardsPayload };
