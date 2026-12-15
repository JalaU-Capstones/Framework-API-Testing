const trelloClient = require('../../../src/api/trelloClient');
const { trackCreated } = require('../../../src/hooks/hookUtils');
const {
  expectJson,
  expectChecklistPayload,
  expectCheckItemPayload,
} = require('./checklistAssertions');
const { LATENCY_CEILING_MS, timeRequest } = require('./checklistsSuiteSetup');

function registerChecklistCreateCases(ctx, RUN_ID) {
  describe('[type:integration][area:checklists][importance:high][suite:regression][suite:crud] POST /checklists', () => {
    it('Should create an empty checklist on the card within the latency ceiling (CHK-01)', async () => {
      const card = ctx.requireCard();
      const name = `CHK01 Release readiness ${RUN_ID}`;
      const { response, elapsedMs } = await timeRequest(
        'POST /checklists',
        () =>
          trelloClient.post('/checklists', null, {
            params: { name, idCard: card.id },
          })
      );

      trackCreated('checklists', response.data, name, card.id);
      expect(response.status).toBe(200);
      expectJson(response);
      expectChecklistPayload(response.data, {
        name,
        idCard: card.id,
        idBoard: ctx.board.id,
        checkItems: [],
      });
      expect(elapsedMs).toBeLessThanOrEqual(LATENCY_CEILING_MS);
    });

    it('Should add an incomplete check item at a numeric position (CHK-10)', async () => {
      const checklist = await ctx.createChecklist(
        `CHK10 Smoke steps ${RUN_ID}`
      );
      const response = await trelloClient.post(
        `/checklists/${checklist.id}/checkItems`,
        null,
        { params: { name: 'Verify login page loads', pos: 1024 } }
      );

      expect(response.status).toBe(200);
      expectJson(response);
      expectCheckItemPayload(response.data, {
        name: 'Verify login page loads',
        idChecklist: checklist.id,
        state: 'incomplete',
        pos: 1024,
      });
    });
  });
}

module.exports = { registerChecklistCreateCases };
