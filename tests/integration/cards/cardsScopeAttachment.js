const trelloClient = require('../../../src/api/trelloClient');
const cardService = require('../../../src/cards/cardService');

// Live fixtures upload only literal in-memory content, never fetch external URLs.
function addScopeAttachment(scope, cardId, name = 'scope-attachment.txt') {
  if (scope.mockMode) {
    return cardService.addCardAttachment(cardId, {
      url: 'https://example.com/cards-scope-attachment.txt',
      name,
    });
  }
  const body = new FormData();
  body.append(
    'file',
    new Blob(['Owned integration fixture\n'], { type: 'text/plain' }),
    name
  );
  body.append('name', name);
  return trelloClient.post(
    `/cards/${encodeURIComponent(cardId)}/attachments`,
    body,
    {
      validateStatus: () => true,
    }
  );
}

module.exports = { addScopeAttachment };
