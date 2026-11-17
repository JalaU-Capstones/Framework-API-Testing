const trelloClient = require('../api/trelloClient');

function requireId(value, name) {
  if (typeof value !== 'string' || value.trim() === '') {
    throw new Error(`${name} must be a non-empty string`);
  }
  return encodeURIComponent(value);
}

// Returns { status, data } for successes and HTTP errors; rethrows network errors.
async function toResult(request) {
  try {
    const { status, data } = await request();
    return { status, data };
  } catch (error) {
    if (error.response) {
      return { status: error.response.status, data: error.response.data };
    }
    throw error;
  }
}

const createCard = (params) =>
  toResult(() => trelloClient.post('/cards', null, { params }));

const getCard = (cardId) =>
  toResult(() => trelloClient.get(`/cards/${requireId(cardId, 'cardId')}`));

const updateCard = (cardId, params) =>
  toResult(() =>
    trelloClient.put(`/cards/${requireId(cardId, 'cardId')}`, null, { params })
  );

const getCardField = (cardId, field = 'name') =>
  toResult(() =>
    trelloClient.get(
      `/cards/${requireId(cardId, 'cardId')}/${requireId(field, 'field')}`
    )
  );

const getCardActions = (cardId, params = { filter: 'all' }) =>
  toResult(() =>
    trelloClient.get(`/cards/${requireId(cardId, 'cardId')}/actions`, {
      params,
    })
  );

const getCardBoard = (cardId) =>
  toResult(() =>
    trelloClient.get(`/cards/${requireId(cardId, 'cardId')}/board`)
  );

const getCardList = (cardId) =>
  toResult(() =>
    trelloClient.get(`/cards/${requireId(cardId, 'cardId')}/list`)
  );

const deleteCard = (cardId) =>
  toResult(() => trelloClient.delete(`/cards/${requireId(cardId, 'cardId')}`));

module.exports = {
  createCard,
  deleteCard,
  getCard,
  getCardActions,
  getCardBoard,
  getCardField,
  getCardList,
  updateCard,
};
