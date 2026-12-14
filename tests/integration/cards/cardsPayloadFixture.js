const trelloClient = require('../../../src/api/trelloClient');
const { testContext } = require('../../../src/context/testContext');
const { trackCreated } = require('../../../src/hooks/hookUtils');

// Large payloads belong in the request body, not the URL/query string.
async function createPayloadCard(listId, label, length) {
  const name = testContext.ownedName(label);
  const { data } = await trelloClient.post('/cards', {
    name,
    idList: listId,
    desc: 'd'.repeat(length),
  });
  return trackCreated('cards', data, name, listId);
}

module.exports = { createPayloadCard };
