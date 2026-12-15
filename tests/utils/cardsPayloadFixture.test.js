jest.mock('../../src/api/trelloClient', () => ({ post: jest.fn() }));
const client = require('../../src/api/trelloClient');
const { testContext } = require('../../src/context/testContext');

it('sends a large owned description in JSON and registers the created card', async () => {
  const {
    createPayloadCard,
  } = require('../integration/cards/cardsPayloadFixture');
  client.post.mockResolvedValue({ data: { id: 'owned-payload-card' } });
  const card = await createPayloadCard('owned-list', 'Large payload', 16000);
  expect(client.post).toHaveBeenCalledWith('/cards', {
    name: expect.any(String),
    idList: 'owned-list',
    desc: 'd'.repeat(16000),
  });
  expect(testContext.isOwned('cards', card.id)).toBe(true);
  expect(testContext.snapshot().resources.cards).toContain(card.id);
});
