const { randomUUID } = require('node:crypto');
const { cleanupOwnedBoards, createTestBoard } = require('../../../src/hooks');
const { createBoardAuditContext } = require('./boardAuditContext');
const trelloClient = require('../../../src/api/trelloClient');

const liveBoardAudit =
  process.env.PERFORMANCE_API_MODE !== 'mock' && !process.env.MOCK_URL?.trim();
const audit = createBoardAuditContext(`preferences-${randomUUID()}`);

(liveBoardAudit ? describe : describe.skip)(
  '[type:integration][area:boards][importance:high][suite:crud] Board preference audit',
  () => {
    beforeAll(() =>
      audit.setup(createTestBoard, `SQE3 preferences audit ${randomUUID()}`)
    );
    afterAll(() => audit.cleanup(cleanupOwnedBoards));

    it('updates and reads back a supported permission preference', async () => {
      const board = audit.requireBoard('preference update');
      const updated = await trelloClient.put(`/boards/${board.id}`, null, {
        params: { prefs_permissionLevel: 'private' },
      });
      expect(updated.status).toBe(200);
      expect(updated.headers['content-type']).toEqual(
        expect.stringContaining('application/json')
      );
      expect(updated.data.prefs.permissionLevel).toBe('private');
      const readback = await trelloClient.get(`/boards/${board.id}`, {
        params: { fields: 'prefs' },
      });
      expect(readback.status).toBe(200);
      expect(readback.data.prefs.permissionLevel).toBe('private');
    });
  }
);
