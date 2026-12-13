const http = require('node:http');

function createCardsPerformanceServer({ getListId, getBoardId }) {
  const cards = new Map();
  let sequence = 0;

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
        idList: url.searchParams.get('idList') || getListId(),
        idBoard: getBoardId(),
      };
      cards.set(id, data);
      status = 201;
    } else if (match) {
      const id = decodeURIComponent(match[1]);
      const sub = match[2];
      if (request.method === 'GET') {
        data = cards.get(id);
        if (!data) status = 404;
        else if (sub === 'board') data = { id: getBoardId() };
        else if (sub === 'list') data = { id: getListId() };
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

module.exports = { createCardsPerformanceServer };
