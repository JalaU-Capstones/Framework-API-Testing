const cardService = require('../../../src/cards/cardService');
const { createCardsScopeEnvironment } = require('./cardsScopeEnvironment');
const { deleteTestCard } = require('../../../src/hooks');
const {
  ID,
  LATENCY_CEILING_MS,
  MALFORMED_ID,
  MISSING_CARD_ID,
  extractErrorMessage,
  timed,
} = require('./cardsTestSupport');

const ATTACHMENT_URL = 'https://example.com/cards-scope-attachment.txt';
const expectFast = (elapsedMs) => {
  expect(elapsedMs).toBeLessThanOrEqual(LATENCY_CEILING_MS);
};

function describeCardsScope() {
  describe('[type:integration][area:cards][importance:high][suite:regression] Cards attachments, members and movement', () => {
    const scope = createCardsScopeEnvironment();
    let card;

    beforeAll(scope.setup);
    afterAll(scope.teardown);

    beforeEach(async () => {
      card = await scope.makeCard('Scope card');
      if (!card?.id) throw new Error('Could not create the scope card.');
    });

    afterEach(async () => {
      if (card?.id) await deleteTestCard(card.id);
      card = undefined;
    });

    describe('[suite:crud] Attachments', () => {
      it('CARD-14 - adds a URL attachment and lists it', async () => {
        const { response, elapsedMs } = await timed(
          'POST /cards/{id}/attachments',
          () =>
            cardService.addCardAttachment(card.id, {
              url: ATTACHMENT_URL,
              name: 'scope-attachment',
            })
        );

        expect(response.status).toBe(200);
        expect(response.data).toEqual(
          expect.objectContaining({
            id: expect.stringMatching(ID),
            url: ATTACHMENT_URL,
            name: 'scope-attachment',
          })
        );
        expectFast(elapsedMs);

        const listed = await cardService.getCardAttachments(card.id);
        expect(listed.status).toBe(200);
        expect(listed.data.map((item) => item.id)).toContain(response.data.id);
      });

      it('CARD-15 - deletes an attachment and removes it from the card', async () => {
        const added = await cardService.addCardAttachment(card.id, {
          url: ATTACHMENT_URL,
        });
        const { response, elapsedMs } = await timed(
          'DELETE /cards/{id}/attachments/{id}',
          () => cardService.deleteCardAttachment(card.id, added.data.id)
        );

        expect(response.status).toBe(200);
        expectFast(elapsedMs);

        const listed = await cardService.getCardAttachments(card.id);
        expect(listed.data.map((item) => item.id)).not.toContain(added.data.id);
      });
    });

    describe('[suite:negative] Attachments', () => {
      it('CARD-16 - rejects an attachment without url', async () => {
        const response = await cardService.addCardAttachment(card.id, {
          name: 'no-url',
        });

        expect(response.status).toBe(400);
        expect(extractErrorMessage(response.data)).toMatch(/url|invalid/i);
      });

      it('CARD-17 - returns 404 when attaching to a missing card', async () => {
        const response = await cardService.addCardAttachment(MISSING_CARD_ID, {
          url: ATTACHMENT_URL,
        });

        expect(response.status).toBe(404);
      });

      it('CARD-18 - rejects a malformed card ID when attaching', async () => {
        const response = await cardService.addCardAttachment(MALFORMED_ID, {
          url: ATTACHMENT_URL,
        });

        expect(response.status).toBe(400);
      });

      it('CARD-19 - reports an unknown attachment ID on delete', async () => {
        const response = await cardService.deleteCardAttachment(
          card.id,
          MISSING_CARD_ID
        );

        expect([400, 404]).toContain(response.status);
      });
    });

    describe('[suite:crud] Members', () => {
      it('CARD-20 - adds the token owner as a card member', async () => {
        const { memberId } = scope.env;
        const { response, elapsedMs } = await timed(
          'POST /cards/{id}/idMembers',
          () => cardService.addCardMember(card.id, memberId)
        );

        expect(response.status).toBe(200);
        expectFast(elapsedMs);

        const members = await cardService.getCardMembers(card.id);
        expect(members.status).toBe(200);
        expect(members.data.map((item) => item.id)).toContain(memberId);
      });

      it('CARD-21 - removes a member from the card', async () => {
        const { memberId } = scope.env;
        await cardService.addCardMember(card.id, memberId);
        const { response, elapsedMs } = await timed(
          'DELETE /cards/{id}/idMembers/{id}',
          () => cardService.removeCardMember(card.id, memberId)
        );

        expect(response.status).toBe(200);
        expectFast(elapsedMs);

        const members = await cardService.getCardMembers(card.id);
        expect(members.data.map((item) => item.id)).not.toContain(memberId);
      });
    });

    describe('[suite:negative] Members', () => {
      it('CARD-22 - rejects a malformed member ID', async () => {
        const response = await cardService.addCardMember(card.id, MALFORMED_ID);

        expect(response.status).toBe(400);
      });

      it('CARD-23 - reports an unknown member ID', async () => {
        const response = await cardService.addCardMember(
          card.id,
          MISSING_CARD_ID
        );

        expect([400, 404]).toContain(response.status);
      });

      it('CARD-24 - returns 404 when adding a member to a missing card', async () => {
        const response = await cardService.addCardMember(
          MISSING_CARD_ID,
          scope.env.memberId
        );

        expect(response.status).toBe(404);
      });
    });

    describe('[suite:crud] Movement', () => {
      it('CARD-25 - moves a card to another list on the same board', async () => {
        const { boardA, listB } = scope.env;
        const { response, elapsedMs } = await timed(
          'PUT /cards/{id} idList',
          () => cardService.updateCard(card.id, { idList: listB })
        );

        expect(response.status).toBe(200);
        expect(response.data.idList).toBe(listB);
        expect(response.data.idBoard).toBe(boardA);
        expectFast(elapsedMs);

        const persisted = await cardService.getCard(card.id);
        expect(persisted.data.idList).toBe(listB);
      });

      it('CARD-26 - moves a card to a list on another board', async () => {
        const { boardB, listOther } = scope.env;
        const { response, elapsedMs } = await timed(
          'PUT /cards/{id} idBoard+idList',
          () =>
            cardService.updateCard(card.id, {
              idBoard: boardB,
              idList: listOther,
            })
        );

        expect(response.status).toBe(200);
        expect(response.data.idBoard).toBe(boardB);
        expect(response.data.idList).toBe(listOther);
        expectFast(elapsedMs);

        const persisted = await cardService.getCard(card.id);
        expect(persisted.data.idBoard).toBe(boardB);
      });
    });

    describe('[suite:negative] Movement', () => {
      it('CARD-27 - rejects a malformed list ID and keeps the card in place', async () => {
        const response = await cardService.updateCard(card.id, {
          idList: MALFORMED_ID,
        });

        expect(response.status).toBe(400);
        const persisted = await cardService.getCard(card.id);
        expect(persisted.data.idList).toBe(scope.env.listA);
      });

      it('CARD-28 - reports an unknown list ID and keeps the card in place', async () => {
        const response = await cardService.updateCard(card.id, {
          idList: MISSING_CARD_ID,
        });

        expect([400, 404]).toContain(response.status);
        const persisted = await cardService.getCard(card.id);
        expect(persisted.data.idList).toBe(scope.env.listA);
      });
    });
  });
}

module.exports = { describeCardsScope };
