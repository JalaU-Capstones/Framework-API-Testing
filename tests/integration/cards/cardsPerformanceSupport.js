const http = require('node:http');
const trelloClient = require('../../../src/api/trelloClient');
const cardService = require('../../../src/cards/cardService');

function describeCardsPerformance() {
  if (
    process.env.PERFORMANCE_API_MODE !== 'mock' &&
    !process.env.MOCK_URL?.trim()
  ) {
    return;
  }
  let server;
  const cards = new Map();
  beforeAll(async () => {
    server = http.createServer((request, response) => {
      const url = new URL(request.url, 'http://127.0.0.1');
      const match = /^\/cards\/([^/]+)(?:\/(board|list|actions|[^/]+))?$/.exec(
        url.pathname
      );
      let status = 200;
      let data = {};
      if (request.method === 'POST' && url.pathname === '/cards') {
        const id = 'card-performance';
        data = {
          id,
          name: url.searchParams.get('name'),
          idList: 'list-performance',
        };
        cards.set(id, data);
        status = 201;
      } else if (match) {
        const id = decodeURIComponent(match[1]);
        if (request.method === 'GET') {
          data = cards.get(id);
          if (!data) status = 404;
          else if (match[2] === 'board') data = { id: 'board-performance' };
          else if (match[2] === 'list') data = { id: 'list-performance' };
          else if (match[2] === 'actions') data = [];
        } else if (request.method === 'PUT') {
          data = {
            ...(cards.get(id) || {}),
            name: url.searchParams.get('name'),
          };
          cards.set(id, data);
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
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
    trelloClient.defaults.baseURL = `http://127.0.0.1:${server.address().port}`;
    trelloClient.defaults.validateStatus = () => true;
    process.env.TRELLO_API_KEY = '';
    process.env.TRELLO_TOKEN = '';
  });
  afterAll(async () => {
    await new Promise((resolve) => server.close(resolve));
  });
  describe('[type:integration][area:cards][importance:medium][suite:performance] Card API lifecycle', () => {
    it('Should cover create, read, field, board, list, actions, update, and delete', async () => {
      const created = await cardService.createCard({
        name: 'Performance card',
        idList: 'list-performance',
      });
      expect(created.status).toBe(201);
      expect((await cardService.getCard(created.data.id)).status).toBe(200);
      expect(
        (await cardService.getCardField(created.data.id, 'name')).status
      ).toBe(200);
      expect((await cardService.getCardBoard(created.data.id)).status).toBe(
        200
      );
      expect((await cardService.getCardList(created.data.id)).status).toBe(200);
      expect((await cardService.getCardActions(created.data.id)).status).toBe(
        200
      );
      expect(
        (await cardService.updateCard(created.data.id, { name: 'Updated' }))
          .status
      ).toBe(200);
      expect((await cardService.deleteCard(created.data.id)).status).toBe(200);
    });
    it('Should return an HTTP error for a missing card', async () => {
      expect((await cardService.getCard('missing-card')).status).toBe(404);
    });
  });
}

module.exports = { describeCardsPerformance };
