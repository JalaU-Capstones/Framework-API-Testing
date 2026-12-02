jest.mock('../../src/api/trelloClient', () => ({
  delete: jest.fn(),
  get: jest.fn(),
  post: jest.fn(),
  put: jest.fn(),
}));

const trelloClient = require('../../src/api/trelloClient');
const { buildCardPayload } = require('../../src/utils/testDataFactory');
const cardService = require('../../src/cards/cardService');

describe('[type:unit][area:cards][importance:high][suite:regression][suite:crud] Cards payload fixtures', () => {
  it('CARD-01 builds a Trello card payload and copies label IDs', () => {
    const labels = ['label-123'];
    const payload = buildCardPayload({
      name: 'Framework card',
      idList: 'list-123',
      description: 'Created by the card API tests',
      idLabels: labels,
    });

    expect(payload).toEqual({
      name: 'Framework card',
      desc: 'Created by the card API tests',
      idList: 'list-123',
      idLabels: ['label-123'],
    });
    expect(payload.idLabels).not.toBe(labels);
  });

  it('defaults optional descriptions and labels safely', () => {
    expect(
      buildCardPayload({ name: 'Minimal card', idList: 'list-123' })
    ).toEqual({
      name: 'Minimal card',
      desc: '',
      idList: 'list-123',
      idLabels: [],
    });
  });
});

describe('[type:unit][area:cards][importance:high][suite:regression][suite:crud] Card service', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    const response = { status: 200, data: { id: 'card-123' } };
    trelloClient.delete.mockResolvedValue(response);
    trelloClient.get.mockResolvedValue(response);
    trelloClient.post.mockResolvedValue(response);
    trelloClient.put.mockResolvedValue(response);
  });

  it('CARD-01 - Should create a card when a valid payload is provided', async () => {
    const payload = buildCardPayload({
      name: 'QA test card',
      idList: 'list-1',
    });

    const result = await cardService.createCard(payload);

    expect(trelloClient.post).toHaveBeenCalledWith('/cards', null, {
      params: payload,
    });
    expect(result).toEqual({ status: 200, data: { id: 'card-123' } });
  });

  it('CARD-02 - Should request the card when its ID is provided', async () => {
    await cardService.getCard('card/123');

    expect(trelloClient.get).toHaveBeenCalledWith('/cards/card%2F123');
  });

  it('CARD-03 - Should update the card when new values are provided', async () => {
    const params = {
      name: 'QA test card updated',
      desc: 'Updated description',
    };

    await cardService.updateCard('card-123', params);

    expect(trelloClient.put).toHaveBeenCalledWith('/cards/card-123', null, {
      params,
    });
  });

  it('CARD-04 - Should request a single field and default to the name', async () => {
    await cardService.getCardField('card-123');
    await cardService.getCardField('card-123', 'desc');

    expect(trelloClient.get).toHaveBeenNthCalledWith(1, '/cards/card-123/name');
    expect(trelloClient.get).toHaveBeenNthCalledWith(2, '/cards/card-123/desc');
  });

  it('CARD-05 - Should request all card actions by default', async () => {
    await cardService.getCardActions('card-123');

    expect(trelloClient.get).toHaveBeenCalledWith('/cards/card-123/actions', {
      params: { filter: 'all' },
    });
  });

  it('CARD-06 and CARD-07 - Should request the board and list of a card', async () => {
    await cardService.getCardBoard('card-123');
    await cardService.getCardList('card-123');

    expect(trelloClient.get).toHaveBeenNthCalledWith(
      1,
      '/cards/card-123/board'
    );
    expect(trelloClient.get).toHaveBeenNthCalledWith(2, '/cards/card-123/list');
  });

  it('CARD-08 - Should delete the card when its ID is provided', async () => {
    await cardService.deleteCard('card-123');

    expect(trelloClient.delete).toHaveBeenCalledWith('/cards/card-123');
  });

  it('CARD-09 - Should return the HTTP error when the card does not exist', async () => {
    trelloClient.get.mockRejectedValue({
      response: { status: 404, data: 'The requested resource was not found.' },
    });

    await expect(cardService.getCard('missing-card')).resolves.toEqual({
      status: 404,
      data: 'The requested resource was not found.',
    });
  });

  it('CARD-10 - Should return the HTTP error when the list ID is missing', async () => {
    trelloClient.post.mockRejectedValue({
      response: { status: 400, data: 'invalid value for idList' },
    });

    await expect(
      cardService.createCard({ name: 'Card without list' })
    ).resolves.toEqual({ status: 400, data: 'invalid value for idList' });
  });

  it('Should rethrow network errors when no HTTP response exists', async () => {
    trelloClient.get.mockRejectedValue(new Error('socket hang up'));

    await expect(cardService.getCard('card-123')).rejects.toThrow(
      'socket hang up'
    );
  });

  it('Should reject the request when the card ID is blank', async () => {
    await expect(cardService.getCard('  ')).rejects.toThrow(
      'cardId must be a non-empty string'
    );
    expect(trelloClient.get).not.toHaveBeenCalled();
  });
});
