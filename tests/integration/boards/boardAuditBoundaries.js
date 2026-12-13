const { expectApiError } = require('./boardAssertions');
const trelloClient = require('../../../src/api/trelloClient');

const liveBoardAudit =
  process.env.PERFORMANCE_API_MODE !== 'mock' && !process.env.MOCK_URL?.trim();

(liveBoardAudit ? describe : describe.skip)(
  '[type:integration][area:boards][importance:high][suite:negative] Board boundary audit',
  () => {
    it('rejects a malformed board identifier without creating or changing a board', async () => {
      const response = await trelloClient.get('/boards/not-a-board', {
        validateStatus: () => true,
      });
      expectApiError(response, [400, 404]);
    });
  }
);
