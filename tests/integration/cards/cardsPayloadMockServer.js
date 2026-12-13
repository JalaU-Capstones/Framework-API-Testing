const http = require('node:http');
const { IDS } = require('./cardsScopeMockServer');

const HEX24 = /^[0-9a-f]{24}$/i;
const TOO_MANY_CARDS = 1000;
const LISTS = new Set([IDS.listMain, IDS.listSecond, IDS.listAlt]);

const ok = (data) => ({ status: 200, data });
const fail = (status, message) => ({ status, data: { message } });

const NESTED = {
  attachments: Array.from({ length: 5 }, (index) => ({
    id: `5a${String(index).padStart(22, '0')}`,
    name: `attachment-${index}`,
    url: `https://example.com/attachment-${index}.txt`,
  })),
  members: [{ id: IDS.member, fullName: 'Mock Member', username: 'mock' }],
};

/**
 * Mock for payload-band, bounded-collection and rate-limit tests.
 * `server.stats` exposes counters the tests assert on:
 * - hits: every request received
 * - rateLimitNext: how many upcoming requests answer 429 (Retry-After: 0)
 * - fillerCount: virtual extra cards on the main board for the
 *   API_TOO_MANY_CARDS_REQUESTED case
 */
function createCardsPayloadMockServer() {
  const cards = new Map();
  const stats = {
    hits: 0,
    rateLimitNext: 0,
    fillerCount: 0,
    cardCount: () => cards.size,
  };
  let sequence = 0;

  function createCard(params) {
    const idList = params.idList;
    if (!idList || !HEX24.test(idList)) {
      return fail(400, 'invalid value for idList');
    }
    if (!LISTS.has(idList)) return fail(404, 'list not found');
    sequence += 1;
    const card = {
      id: `5c${String(sequence).padStart(22, '0')}`,
      name: params.name || 'Mock card',
      desc: params.desc || '',
      idList,
      idBoard: idList === IDS.listAlt ? IDS.boardAlt : IDS.boardMain,
    };
    cards.set(card.id, card);
    return ok(card);
  }

  function readCard(card, query) {
    const fields = query.get('fields');
    if (fields) {
      const picked = { id: card.id };
      for (const field of fields.split(',')) picked[field] = card[field];
      return ok(picked);
    }
    const data = { ...card };
    for (const key of Object.keys(NESTED)) {
      if (query.get(key) === 'true') data[key] = NESTED[key];
    }
    return ok(data);
  }

  function boardCards(boardId, query) {
    const own = [...cards.values()].filter((item) => item.idBoard === boardId);
    const filler = boardId === IDS.boardMain ? stats.fillerCount : 0;
    const total = own.length + filler;
    const rawLimit = query.get('limit');
    if (rawLimit === null && total > TOO_MANY_CARDS) {
      return fail(400, 'API_TOO_MANY_CARDS_REQUESTED');
    }
    const limit = rawLimit === null ? total : Number(rawLimit);
    const result = own.slice(0, limit);
    for (
      let index = result.length;
      index < Math.min(limit, total);
      index += 1
    ) {
      result.push({ id: `filler-${index}`, name: `Filler ${index}`, desc: '' });
    }
    return ok(result);
  }

  function route(method, pathname, query, body) {
    if (method === 'GET' && pathname === '/members/me') {
      return ok({ id: IDS.member });
    }
    if (method === 'POST' && pathname === '/cards') {
      return createCard({ ...Object.fromEntries(query), ...body });
    }
    const board = /^\/boards\/([^/]+)\/cards$/.exec(pathname);
    if (method === 'GET' && board) return boardCards(board[1], query);
    const match = /^\/cards\/([^/]+)$/.exec(pathname);
    if (!match) return fail(404, 'not found');
    if (!HEX24.test(match[1])) return fail(400, 'invalid id');
    const card = cards.get(match[1]);
    if (!card) return fail(404, 'card not found');
    if (method === 'GET') return readCard(card, query);
    if (method === 'DELETE') {
      cards.delete(card.id);
      return ok({ limits: {} });
    }
    return fail(404, 'not found');
  }

  const server = http.createServer((request, response) => {
    const chunks = [];
    request.on('data', (chunk) => chunks.push(chunk));
    request.on('end', () => {
      stats.hits += 1;
      const url = new URL(request.url, 'http://127.0.0.1');
      let body = {};
      try {
        body = JSON.parse(Buffer.concat(chunks).toString() || '{}');
      } catch {
        body = {};
      }
      const headers = { 'content-type': 'application/json' };
      let result;
      if (stats.rateLimitNext > 0) {
        stats.rateLimitNext -= 1;
        headers['retry-after'] = '0';
        result = fail(429, 'rate limit exceeded');
      } else {
        result = route(request.method, url.pathname, url.searchParams, body);
      }
      response.writeHead(result.status, headers);
      response.end(JSON.stringify(result.data));
    });
  });
  server.stats = stats;
  return server;
}

module.exports = { createCardsPayloadMockServer };
