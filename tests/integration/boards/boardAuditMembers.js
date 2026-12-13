const { randomUUID } = require('node:crypto');
const { cleanupOwnedBoards, createTestBoard } = require('../../../src/hooks');
const { createBoardAuditContext } = require('./boardAuditContext');
const trelloClient = require('../../../src/api/trelloClient');

const audit = createBoardAuditContext(`members-${randomUUID()}`);

describe('[type:integration][area:boards][importance:high][suite:crud] Board member and field audit', () => {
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
    expect(response.data).toEqual(
      expect.objectContaining({
        id: board.id,
        name: expect.any(String),
        closed: expect.any(Boolean),
        prefs: expect.objectContaining({ permissionLevel: expect.any(String) }),
      })
    );
    expect(response.data.members).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          id: expect.any(String),
          fullName: expect.any(String),
          username: expect.any(String),
        }),
      ])
    );
  });
});
