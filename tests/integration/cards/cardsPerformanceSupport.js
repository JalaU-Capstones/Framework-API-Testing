const http = require('node:http');
const trelloClient = require('../../../src/api/trelloClient');
const cardService = require('../../../src/cards/cardService');
const configuration = require('../../../src/config/configuration');
const { testContext } = require('../../../src/context/testContext');
const { getBoardLists } = require('../../../src/hooks');
const { boundedProfile } = require('../../../src/utils/loadProfiles');
const {
  createPerformanceReport,
  writePerformanceReport,
} = require('../../../src/utils/performanceReport');
const {
  getWorkspaceBoards,
} = require('../../../src/utils/integrationWorkspace');

const ACCEPT_ANY_STATUS = { validateStatus: () => true };

function isMockMode() {
  return (
    process.env.PERFORMANCE_API_MODE === 'mock' ||
    Boolean(process.env.MOCK_URL?.trim())
  );
}

function describeCardsPerformance() {
  const mockMode = isMockMode();
  let server;
  let listId = 'list-performance';
  let boardId = 'board-performance';
  let sequence = 0;
  const cards = new Map();
  const original = {};

  function createServer() {
    return http.createServer((request, response) => {
      const url = new URL(request.url, 'http://127.0.0.1');
      const match = /^\/cards\/([^/]+)(?:\/(board|list|actions|[^/]+))?$/.exec(
        url.pathname
      );
      let status = 200;
      let data = {};
      if (request.method === 'POST' && url.pathname === '/cards') {
        sequence += 1;
        const id = `card-performance-${sequence}`;
        data = {
          id,
          name: url.searchParams.get('name') || 'Performance card',
          desc: url.searchParams.get('desc') || '',
          idList: url.searchParams.get('idList') || listId,
          idBoard: boardId,
        };
        cards.set(id, data);
        status = 201;
      } else if (match) {
        const id = decodeURIComponent(match[1]);
        const sub = match[2];
        if (request.method === 'GET') {
          data = cards.get(id);
          if (!data) status = 404;
          else if (sub === 'board') data = { id: boardId };
          else if (sub === 'list') data = { id: listId };
          else if (sub === 'actions') data = [];
          else if (sub === 'name') data = { _value: data.name };
        } else if (request.method === 'PUT') {
          if (!cards.has(id)) {
            status = 404;
            data = { message: 'not found' };
          } else {
            data = {
              ...cards.get(id),
              name: url.searchParams.get('name') || cards.get(id).name,
              desc: url.searchParams.get('desc') ?? cards.get(id).desc,
            };
            cards.set(id, data);
          }
        } else if (request.method === 'DELETE') {
          cards.delete(id);
        }
      } else {
        status = 404;
        data = { message: 'not found' };
      }
      response.writeHead(status, { 'content-type': 'application/json' });
      response.end(JSON.stringify(data));
    });
  }

  async function timed(operation) {
    const startedAt = process.hrtime.bigint();
    const response = await operation();
    const elapsedMs = Number(process.hrtime.bigint() - startedAt) / 1_000_000;
    const body =
      typeof response.data === 'string'
        ? response.data
        : JSON.stringify(response.data || {});
    return {
      status: response.status,
      latencyMs: elapsedMs,
      data: response.data,
      payloadBytes: Buffer.byteLength(body),
    };
  }

  // Read operations rotated after the create (index 0) and update (index 1).
  const readOperations = [
    (id) => trelloClient.get(`/cards/${id}`, ACCEPT_ANY_STATUS),
    (id) => trelloClient.get(`/cards/${id}/name`, ACCEPT_ANY_STATUS),
    (id) => trelloClient.get(`/cards/${id}/list`, ACCEPT_ANY_STATUS),
    (id) => trelloClient.get(`/cards/${id}/board`, ACCEPT_ANY_STATUS),
  ];

  describe('[type:integration][area:cards][importance:medium][suite:performance] Cards API performance', () => {
    beforeAll(async () => {
      if (mockMode) {
        server = createServer();
        await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
        original.baseURL = trelloClient.defaults.baseURL;
        original.validateStatus = trelloClient.defaults.validateStatus;
        original.key = process.env.TRELLO_API_KEY;
        original.token = process.env.TRELLO_TOKEN;
        trelloClient.defaults.baseURL = `http://127.0.0.1:${server.address().port}`;
        trelloClient.defaults.validateStatus = () => true;
        process.env.TRELLO_API_KEY = '';
        process.env.TRELLO_TOKEN = '';
        return;
      }
      // Live mode: reuse a pre-existing open board and its first open list.
      const boards = await getWorkspaceBoards(configuration.trelloWorkspaceId);
      const board = boards.find((item) => item.closed !== true);
      if (!board) throw new Error('No pre-existing live board is available');
      const lists = await getBoardLists(board.id);
      const list = lists.find((item) => item.closed !== true);
      if (!list) throw new Error('No pre-existing open list is available');
      boardId = board.id;
      listId = list.id;
    });

    afterAll(async () => {
      if (!server) return;
      await new Promise((resolve) => server.close(resolve));
      trelloClient.defaults.baseURL = original.baseURL;
      trelloClient.defaults.validateStatus = original.validateStatus;
      process.env.TRELLO_API_KEY = original.key ?? '';
      process.env.TRELLO_TOKEN = original.token ?? '';
    });

    it.each(['ramp-up', 'spike', 'stress'])(
      'Should execute bounded %s card CRUD requests',
      async (profileName) => {
        const profile = boundedProfile(profileName);
        const count = mockMode ? profile.requestsPerStep : 8;
        const samples = [];
        const statusCounts = {};
        let cardId;
        try {
          for (let index = 0; index < count; index += 1) {
            let sample;
            if (index === 0) {
              const name = testContext.markName(
                testContext.uniqueName(`Perf-${profileName}`)
              );
              sample = await timed(() =>
                trelloClient.post('/cards', null, {
                  ...ACCEPT_ANY_STATUS,
                  params: { name, idList: listId },
                })
              );
              cardId = sample.status < 300 ? sample.data?.id : undefined;
              if (cardId && !mockMode) {
                testContext.track('cards', cardId, name);
              }
            } else if (index === 1 && cardId) {
              sample = await timed(() =>
                trelloClient.put(`/cards/${cardId}`, null, {
                  ...ACCEPT_ANY_STATUS,
                  params: { name: 'Perf-updated', desc: 'Perf description' },
                })
              );
            } else if (cardId) {
              const read = readOperations[(index - 2) % readOperations.length];
              sample = await timed(() => read(cardId));
            } else {
              sample = await timed(() =>
                trelloClient.get(
                  '/cards/performance-missing',
                  ACCEPT_ANY_STATUS
                )
              );
            }
            samples.push(sample);
            statusCounts[sample.status] =
              (statusCounts[sample.status] || 0) + 1;
          }
        } finally {
          if (cardId) {
            await timed(() =>
              trelloClient.delete(`/cards/${cardId}`, ACCEPT_ANY_STATUS)
            );
          }
        }
        const report = createPerformanceReport(profileName, samples, {
          requestedThroughput: count,
          achievedThroughput: samples.length,
          statusCounts,
          retry429Count: statusCounts[429] || 0,
        });
        expect(report.minMs).toBeGreaterThanOrEqual(0);
        expect(report.p95Ms).toBeGreaterThanOrEqual(report.minMs);
        expect(report.retry429Count).toBe(0);
        if (process.env.WRITE_CARDS_PERFORMANCE === '1') {
          writePerformanceReport(
            report,
            `reports/cards-api-${profileName}.json`
          );
        }
      }
    );

    // Cobertura del servicio (create, read, field, board, list, actions,
    // update, delete). Solo en modo mock: en vivo ya la cubre cards.integration.test.js.
    (mockMode ? it : it.skip)(
      'Should cover create, read, field, board, list, actions, update, and delete',
      async () => {
        const created = await cardService.createCard({
          name: 'Performance card',
          idList: listId,
        });
        expect(created.status).toBe(201);
        const id = created.data.id;
        expect((await cardService.getCard(id)).status).toBe(200);
        expect((await cardService.getCardField(id, 'name')).status).toBe(200);
        expect((await cardService.getCardBoard(id)).status).toBe(200);
        expect((await cardService.getCardList(id)).status).toBe(200);
        expect((await cardService.getCardActions(id)).status).toBe(200);
        expect(
          (await cardService.updateCard(id, { name: 'Updated' })).status
        ).toBe(200);
        expect((await cardService.deleteCard(id)).status).toBe(200);
      }
    );

    (mockMode ? it : it.skip)(
      'Should return an HTTP error for a missing card',
      async () => {
        expect((await cardService.getCard('missing-card')).status).toBe(404);
      }
    );
  });
}

module.exports = { describeCardsPerformance };
