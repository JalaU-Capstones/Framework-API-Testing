const http = require('node:http');

const HEX24 = /^[0-9a-f]{24}$/i;
const CARD_ROUTE = /^\/cards\/([^/]+)(?:\/([^/]+)(?:\/([^/]+))?)?$/;

const IDS = {
  boardMain: '5f0000000000000000000001',
  boardAlt: '5f0000000000000000000002',
  listMain: '5f1000000000000000000001',
  listSecond: '5f1000000000000000000002',
  listAlt: '5f1000000000000000000003',
  member: '5f2000000000000000000001',
};

const LIST_BOARD = {
  [IDS.listMain]: IDS.boardMain,
  [IDS.listSecond]: IDS.boardMain,
  [IDS.listAlt]: IDS.boardAlt,
};

const ok = (data) => ({ status: 200, data });
const fail = (status, message) => ({ status, data: { message } });

function createCardsScopeMockServer() {
  const cards = new Map();
  const attachments = new Map();
  const members = new Map();
  let sequence = 0;

  const nextId = (prefix) => {
    sequence += 1;
    return `${prefix}${String(sequence).padStart(22, '0')}`;
  };

  function validateTarget(params) {
    const listId = params.get('idList');
    const boardId = params.get('idBoard');
    if (listId === null) return null;
    if (!HEX24.test(listId)) return fail(400, 'invalid value for idList');
    if (!LIST_BOARD[listId]) return fail(404, 'list not found');
    if (boardId !== null && boardId !== LIST_BOARD[listId]) {
      return fail(400, 'invalid value for idBoard');
    }
    return null;
  }

  function createCard(params) {
    const invalid = validateTarget(params);
    if (invalid) return invalid;
    const idList = params.get('idList');
    if (idList === null) return fail(400, 'invalid value for idList');
    const id = nextId('5c');
    const card = {
      id,
      name: params.get('name') || 'Mock card',
      desc: params.get('desc') || '',
      idList,
      idBoard: LIST_BOARD[idList],
    };
    cards.set(id, card);
    attachments.set(id, []);
    members.set(id, []);
    return ok(card);
  }

  function updateCard(card, params) {
    const invalid = validateTarget(params);
    if (invalid) return invalid;
    const idList = params.get('idList') || card.idList;
    const updated = {
      ...card,
      name: params.get('name') || card.name,
      desc: params.get('desc') ?? card.desc,
      idList,
      idBoard: LIST_BOARD[idList],
    };
    cards.set(card.id, updated);
    return ok(updated);
  }

  function cardRoute(method, card, sub, params) {
    if (method === 'DELETE' && !sub) {
      cards.delete(card.id);
      return ok({ limits: {} });
    }
    if (method === 'PUT' && !sub) return updateCard(card, params);
    if (method !== 'GET') return fail(404, 'not found');
    if (!sub) return ok(card);
    if (sub === 'board') return ok({ id: card.idBoard });
    if (sub === 'list') return ok({ id: card.idList });
    if (sub === 'actions') return ok([]);
    if (sub === 'name') return ok({ _value: card.name });
    return fail(404, 'not found');
  }

  function attachmentRoute(method, card, params, attachmentId) {
    const list = attachments.get(card.id);
    if (method === 'POST') {
      const url = params.get('url');
      if (!url) return fail(400, 'invalid value for url');
      const attachment = {
        id: nextId('5a'),
        name: params.get('name') || url,
        url,
      };
      list.push(attachment);
      return ok(attachment);
    }
    if (method === 'GET') return ok(list);
    if (method === 'DELETE' && attachmentId) {
      if (!HEX24.test(attachmentId)) return fail(400, 'invalid id');
      const index = list.findIndex((item) => item.id === attachmentId);
      if (index === -1) return fail(404, 'attachment not found');
      list.splice(index, 1);
      return ok({ limits: {} });
    }
    return fail(404, 'not found');
  }

  function memberRoute(method, card, params, memberId) {
    const list = members.get(card.id);
    const view = () => list.map((id) => ({ id }));
    if (method === 'POST') {
      const value = params.get('value');
      if (!value || !HEX24.test(value)) return fail(400, 'invalid id');
      if (value !== IDS.member) return fail(404, 'member not found');
      if (!list.includes(value)) list.push(value);
      return ok(view());
    }
    if (method === 'GET') return ok(view());
    if (method === 'DELETE' && memberId) {
      if (!HEX24.test(memberId)) return fail(400, 'invalid id');
      if (!list.includes(memberId)) return fail(404, 'member not on card');
      list.splice(list.indexOf(memberId), 1);
      return ok(view());
    }
    return fail(404, 'not found');
  }

  function route(method, pathname, params) {
    if (method === 'GET' && pathname === '/members/me') {
      return ok({ id: IDS.member });
    }
    if (method === 'POST' && pathname === '/cards') return createCard(params);
    const match = CARD_ROUTE.exec(pathname);
    if (!match) return fail(404, 'not found');
    const id = decodeURIComponent(match[1]);
    if (!HEX24.test(id)) return fail(400, 'invalid id');
    const card = cards.get(id);
    if (!card) return fail(404, 'card not found');
    const [, , sub, extra] = match;
    if (sub === 'attachments') {
      return attachmentRoute(method, card, params, extra);
    }
    if (sub === 'idMembers' || sub === 'members') {
      return memberRoute(method, card, params, extra);
    }
    return cardRoute(method, card, sub, params);
  }

  return http.createServer((request, response) => {
    const url = new URL(request.url, 'http://127.0.0.1');
    const { status, data } = route(
      request.method,
      url.pathname,
      url.searchParams
    );
    response.writeHead(status, { 'content-type': 'application/json' });
    response.end(JSON.stringify(data));
  });
}

module.exports = { IDS, createCardsScopeMockServer };
