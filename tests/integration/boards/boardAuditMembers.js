const { randomUUID } = require('node:crypto');
const { cleanupOwnedBoards, createTestBoard } = require('../../../src/hooks');
const { createBoardAuditContext } = require('./boardAuditContext');
const trelloClient = require('../../../src/api/trelloClient');

const liveBoardAudit =
  process.env.PERFORMANCE_API_MODE !== 'mock' && !process.env.MOCK_URL?.trim();
const audit = createBoardAuditContext(`members-${randomUUID()}`);

(liveBoardAudit ? describe : describe.skip)(
  '[type:integration][area:boards][importance:high][suite:crud] Board member and field audit',
  () => {
    beforeAll(() =>
      audit.setup(createTestBoard, `SQE3 members audit ${randomUUID()}`)
    );
    afterAll(() => audit.cleanup(cleanupOwnedBoards));

    it('returns supported board fields and nested members', async () => {
      const board = audit.requireBoard('member read');
      const response = await trelloClient.get(`/boards/${board.id}`, {
        params: {
          fields: 'id,name,closed,prefs',
          members: 'all',
          member_fields: 'fullName,username',
        },
      });
      expect(response.status).toBe(200);
      expect(response.headers['content-type']).toEqual(
        expect.stringContaining('application/json')
      );
      expect(response.data.id === board.id).toBe(true);
      expect(typeof response.data.name).toBe('string');
      expect(typeof response.data.closed).toBe('boolean');
      expect(typeof response.data.prefs?.permissionLevel).toBe('string');
      expect(Array.isArray(response.data.members)).toBe(true);
      expect(response.data.members.length).toBeGreaterThan(0);
      expect(
        response.data.members.every((member) =>
          ['id', 'fullName', 'username'].every(
            (field) => typeof member[field] === 'string'
          )
        )
      ).toBe(true);
    });
  }
);
