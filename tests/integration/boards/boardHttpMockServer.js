const http = require('node:http');

function send(response, status, data, headers = {}) {
  response.writeHead(status, {
    'content-type': 'application/json',
    ...headers,
  });
  response.end(JSON.stringify(data));
}

function createBoardHttpServer() {
  const state = { boards: new Map(), lists: new Map(), deletedBoards: [] };
  let sequence = 0;
  let limitNext = false;

  const server = http.createServer((request, response) => {
    const url = new URL(request.url, 'http://127.0.0.1');
    if (limitNext) {
      limitNext = false;
      send(
        response,
        429,
        { error: 'RATE_LIMIT_EXCEEDED' },
        {
          'retry-after': '0',
          'x-rate-limit-remaining': '0',
          'x-rate-limit-api-token': 'mock-token',
          'x-rate-limit-api-key': 'mock-key',
        }
      );
      return;
    }

    if (request.method === 'POST' && url.pathname === '/boards') {
      const id = `mock-board-${++sequence}`;
      const board = {
        id,
        name: url.searchParams.get('name'),
        idOrganization: url.searchParams.get('idOrganization'),
        closed: false,
      };
      state.boards.set(id, board);
      state.lists.set(id, []);
      send(response, 200, board);
      return;
    }
  });

  return {
    server,
    state,
    rateLimitNext: () => {
      limitNext = true;
    },
  };
}

module.exports = { createBoardHttpServer };
