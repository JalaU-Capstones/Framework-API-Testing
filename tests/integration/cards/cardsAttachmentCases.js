const cardService = require('../../../src/cards/cardService');
const { deletedFixture } = require('../deletedFixture');
const { addScopeAttachment } = require('./cardsScopeAttachment');
const {
  ID,
  LATENCY_CEILING_MS,
  MALFORMED_ID,
  extractErrorMessage,
  timed,
} = require('./cardsTestSupport');

function registerCardAttachmentCases(scope, getCard) {
  describe('[suite:crud] Attachments', () => {
    it('CARD-14 - adds an owned attachment and lists it', async () => {
      const { response, elapsedMs } = await timed(
        'POST /cards/{id}/attachments',
        () => addScopeAttachment(scope, getCard().id)
      );
      expect(response.status).toBe(200);
      expect(response.data).toEqual(
        expect.objectContaining({
          id: expect.stringMatching(ID),
          name: 'scope-attachment.txt',
        })
      );
      expect(elapsedMs).toBeLessThanOrEqual(LATENCY_CEILING_MS);
      const listed = await cardService.getCardAttachments(getCard().id);
      expect(listed.status).toBe(200);
      expect(listed.data.map((item) => item.id)).toContain(response.data.id);
    });

    it('CARD-15 - deletes an attachment and removes it from the card', async () => {
      const added = await addScopeAttachment(scope, getCard().id);
      expect(added.status).toBe(200);
      const { response, elapsedMs } = await timed(
        'DELETE /cards/{id}/attachments/{id}',
        () => cardService.deleteCardAttachment(getCard().id, added.data.id)
      );
      expect(response.status).toBe(200);
      expect(elapsedMs).toBeLessThanOrEqual(LATENCY_CEILING_MS);
      const listed = await cardService.getCardAttachments(getCard().id);
      expect(listed.data.map((item) => item.id)).not.toContain(added.data.id);
    });
  });

  describe('[suite:negative] Attachments', () => {
    it('CARD-16 - rejects an attachment without url or file', async () => {
      const response = await cardService.addCardAttachment(getCard().id, {
        name: 'no-url',
      });
      expect(response.status).toBe(400);
      expect(extractErrorMessage(response.data)).toMatch(/url|invalid/i);
    });

    it('CARD-17 - returns 404 when attaching to a deleted owned card', async () => {
      const id = await deletedFixture('cards', () =>
        scope.makeCard('Deleted attachment target')
      );
      expect((await addScopeAttachment(scope, id)).status).toBe(404);
    });

    (scope.mockMode ? it : it.skip)(
      'CARD-18 - rejects a malformed card ID when attaching',
      async () => {
        expect((await addScopeAttachment(scope, MALFORMED_ID)).status).toBe(
          400
        );
      }
    );

    it('CARD-19 - reports an already deleted owned attachment', async () => {
      const added = await addScopeAttachment(scope, getCard().id);
      expect(added.status).toBe(200);
      expect(
        (await cardService.deleteCardAttachment(getCard().id, added.data.id))
          .status
      ).toBe(200);
      const response = await cardService.deleteCardAttachment(
        getCard().id,
        added.data.id
      );
      expect([400, 404]).toContain(response.status);
    });
  });
}

module.exports = { registerCardAttachmentCases };
