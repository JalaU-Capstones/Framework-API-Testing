const http = require('node:http');

const HEX24 = /^[0-9a-f]{24}$/i;
const MAX_NAME = 16384;
const IDS = Object.freeze({
  board: 'b0000000000000000000000a',
  list: 'b1000000000000000000000a',
  card: 'c0000000000000000000000a',
});

const ok = (data) => ({ status: 200, data });
const fail = (status, message) => ({ status, data: { message } });
const invalidName = (name) =>
  typeof name !== 'string' || name.length === 0 || name.length > MAX_NAME;

/**
 * Offline Trello double for the checklist module: one pre-existing board,
 * list and card, plus checklist and checkItem CRUD with Trello-like errors.
 * `server.stats` lets tests assert outbound behaviour without live quota:
 * - hits / log: every request received (method and path only)
 * - rateLimitNext: number of upcoming requests answered with 429
 * - failNext: { method, pattern, status } answered once with that status
 */
function createChecklistsMockServer() {
  const checklists = new Map();
  const stats = { hits: 0, log: [], rateLimitNext: 0, failNext: null };
  let sequence = 0;
  const nextId = (prefix) =>
    `${prefix}${String((sequence += 1)).padStart(22, '0')}`;
  const findItem = (checklist, itemId) =>
    checklist?.checkItems.find((item) => item.id === itemId);

  function createChecklist(query) {
    const idCard = query.get('idCard');
    if (!idCard || !HEX24.test(idCard)) {
      return fail(400, 'invalid value for idCard');
    }
    if (idCard !== IDS.card) return fail(404, 'card not found');
    const name = query.get('name') ?? '';
    if (name.length > MAX_NAME) return fail(400, 'invalid value for name');
    const checklist = {
      id: nextId('5e'),
      name,
      idBoard: IDS.board,
      idCard,
      pos: 16384 * (checklists.size + 1),
      checkItems: [],
      limits: {},
    };
    checklists.set(checklist.id, checklist);
    return ok(checklist);
  }

  function addItem(checklist, query) {
    const name = query.get('name');
    if (invalidName(name)) return fail(400, 'invalid value for name');
    const rawPos = query.get('pos');
    const positions = checklist.checkItems.map((item) => item.pos);
    let pos = Math.max(0, ...positions) + 16384;
    if (rawPos === 'top') pos = Math.min(16384, ...positions) / 2;
    else if (rawPos !== null && rawPos !== 'bottom') pos = Number(rawPos);
    if (!Number.isFinite(pos)) return fail(400, 'invalid value for pos');
    const item = {
      id: nextId('5f'),
      name,
      idChecklist: checklist.id,
      state: query.get('checked') === 'true' ? 'complete' : 'incomplete',
      pos,
      due: null,
      idMember: null,
    };
    checklist.checkItems.push(item);
    checklist.checkItems.sort((a, b) => a.pos - b.pos);
    return ok(item);
  }

  function updateItem(cardId, itemId, query) {
    if (!HEX24.test(cardId) || !HEX24.test(itemId)) {
      return fail(400, 'invalid id');
    }
    const checklist = [...checklists.values()].find(
      (entry) => entry.idCard === cardId && findItem(entry, itemId)
    );
    const item = findItem(checklist, itemId);
    if (!item) return fail(404, 'check item not found');
    const state = query.get('state');
    if (state && !['complete', 'incomplete'].includes(state)) {
      return fail(400, 'invalid value for state');
    }
    const name = query.get('name');
    if (name !== null && invalidName(name)) {
      return fail(400, 'invalid value for name');
    }
    Object.assign(item, {
      state: state || item.state,
      name: name ?? item.name,
    });
    return ok(item);
  }

  function readChecklist(checklist, field, query) {
    if (!field) {
      const fields = query.get('fields');
      const data = { ...checklist };
      if (query.get('checkItems') === 'none') delete data.checkItems;
      if (!fields) return ok(data);
      const picked = { id: checklist.id };
      for (const key of fields.split(',')) picked[key] = checklist[key];
      return ok(picked);
    }
    if (field === 'checkItems') {
      const filter = query.get('filter');
      return ok(filter === 'none' ? [] : checklist.checkItems);
    }
    if (!(field in checklist)) return fail(404, 'Cannot GET this field');
    return ok({ _value: checklist[field] });
  }

  function route(method, pathname, query) {
    if (method === 'POST' && pathname === '/checklists') {
      return createChecklist(query);
    }
    const cardItem = /^\/cards\/([^/]+)\/checkItem\/([^/]+)$/.exec(pathname);
    if (cardItem && method === 'PUT') {
      return updateItem(cardItem[1], cardItem[2], query);
    }
    const cardLists = /^\/cards\/([^/]+)\/checklists$/.exec(pathname);
    if (cardLists && method === 'GET') {
      return ok(
        [...checklists.values()].filter((c) => c.idCard === cardLists[1])
      );
    }
    const match = /^\/checklists\/([^/]+)(?:\/([^/]+))?(?:\/([^/]+))?$/.exec(
      pathname
    );
    if (!match) return fail(404, 'not found');
    const [, id, field, itemId] = match;
    if (!HEX24.test(id)) return fail(400, 'invalid id');
    const checklist = checklists.get(id);
    if (!checklist) return fail(404, 'checklist not found');
    if (field === 'checkItems' && method === 'POST') {
      return addItem(checklist, query);
    }
    if (field === 'checkItems' && itemId) {
      const item = findItem(checklist, itemId);
      if (!item) return fail(404, 'check item not found');
      if (method === 'GET') return ok(item);
      if (method === 'DELETE') {
        checklist.checkItems = checklist.checkItems.filter((i) => i !== item);
        return ok({ limits: {} });
      }
    }
    if (method === 'GET') return readChecklist(checklist, field, query);
    if (method === 'PUT' && !field) {
      const name = query.get('name');
      if (name !== null && invalidName(name)) {
        return fail(400, 'invalid value for name');
      }
      checklist.name = name ?? checklist.name;
      return ok(checklist);
    }
    if (method === 'DELETE' && !field) {
      checklists.delete(id);
      return ok({ limits: {} });
    }
    return fail(404, 'not found');
  }

  const server = http.createServer((request, response) => {
    const chunks = [];
    request.on('data', (chunk) => chunks.push(chunk));
    request.on('end', () => {
      const url = new URL(request.url, 'http://127.0.0.1');
      // Trello reads fields from the query or a JSON body; merge both.
      try {
        const body = JSON.parse(Buffer.concat(chunks).toString() || '{}');
        for (const [key, value] of Object.entries(body)) {
          url.searchParams.set(key, String(value));
        }
      } catch {
        // Non-JSON bodies are ignored, as for the query-only endpoints.
      }
      stats.hits += 1;
      stats.log.push(`${request.method} ${url.pathname}`);
      const headers = { 'content-type': 'application/json; charset=utf-8' };
      const forced = stats.failNext;
      let result;
      if (stats.rateLimitNext > 0) {
        stats.rateLimitNext -= 1;
        headers['retry-after'] = '2';
        headers['x-rate-limit-api-token-interval-ms'] = '10000';
        result = fail(429, 'API_TOKEN_LIMIT_EXCEEDED');
      } else if (
        forced &&
        forced.method === request.method &&
        forced.pattern.test(url.pathname)
      ) {
        stats.failNext = null;
        result = fail(forced.status, 'forced failure');
      } else {
        result = route(request.method, url.pathname, url.searchParams);
      }
      const body = JSON.stringify(result.data);
      headers['content-length'] = Buffer.byteLength(body);
      response.writeHead(result.status, headers);
      response.end(body);
    });
  });
  server.stats = stats;
  server.checklistCount = () => checklists.size;
  return server;
}

module.exports = { IDS, MAX_NAME, createChecklistsMockServer };
