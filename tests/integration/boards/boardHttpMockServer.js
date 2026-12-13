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
        desc: url.searchParams.get('desc') || '',
        prefs: { permissionLevel: 'private' },
        idOrganization: url.searchParams.get('idOrganization'),
        closed: false,
      };
      state.boards.set(id, board);
      state.lists.set(id, []);
      send(response, 200, board);
      return;
    }

    const listRoute = /^\/boards\/([^/]+)\/lists$/.exec(url.pathname);
    if (listRoute && request.method === 'POST') {
      const boardId = decodeURIComponent(listRoute[1]);
      if (!state.boards.has(boardId))
        return send(response, 404, { error: 'NOT_FOUND' });
      const list = {
        id: `mock-list-${++sequence}`,
        idBoard: boardId,
        name: url.searchParams.get('name'),
        closed: false,
      };
      state.lists.get(boardId).push(list);
      send(response, 200, list);
      return;
    }

    const boardRoute = /^\/boards\/([^/]+)$/.exec(url.pathname);
    if (boardRoute) {
      const id = decodeURIComponent(boardRoute[1]);
      const board = state.boards.get(id);
      if (!board) return send(response, 404, { error: 'NOT_FOUND' });
      if (request.method === 'DELETE') {
        state.boards.delete(id);
        state.lists.delete(id);
        state.deletedBoards.push(id);
        return send(response, 200, { _value: null });
      }
      if (request.method === 'PUT') {
        for (const field of ['name', 'desc']) {
          if (url.searchParams.has(field))
            board[field] = url.searchParams.get(field);
        }
        if (url.searchParams.has('prefs_permissionLevel')) {
          board.prefs.permissionLevel = url.searchParams.get(
            'prefs_permissionLevel'
          );
        }
        return send(response, 200, board);
      }
      if (request.method === 'GET') {
        const result = { ...board };
        if (url.searchParams.get('lists') === 'all')
          result.lists = state.lists.get(id);
        if (url.searchParams.get('members') === 'all')
          result.members = [
            {
              id: 'mock-member-1',
              fullName: 'Local Mock Member',
              username: 'local-member',
            },
          ];
        return send(response, 200, result);
      }
    }
    send(response, 404, { error: 'NOT_FOUND' });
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
