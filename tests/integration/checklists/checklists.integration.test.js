const trelloClient = require('../../../src/api/trelloClient');
const { buildChecklistPayload } = require('../../../src/utils/testDataFactory');
const { cleanupOwnedBoards } = require('../../../src/hooks');
const { HOOK_NAME, createChecklistFixture } = require('./checklistFixture');
const { describeDatasets } = require('../datasetSuite');

jest.setTimeout(30000);

const ID = /^[0-9a-f]{24}$/;
const MISSING_URL = '/checklists/000000000000000000000000';
const ACCEPT_ANY_STATUS = { validateStatus: () => true };
const CHECKLIST_SCHEMA = expect.objectContaining({
  id: expect.stringMatching(ID),
  name: expect.any(String),
  idBoard: expect.stringMatching(ID),
  idCard: expect.stringMatching(ID),
  pos: expect.any(Number),
  checkItems: expect.any(Array),
});

const cleanupFixture = (fx) => fx && cleanupOwnedBoards([fx.board.id]);
const expectJson = (res) =>
  expect(res.headers['content-type']).toEqual(
    expect.stringContaining('application/json')
  );
const asText = (res) => JSON.stringify(res.data);

describe('[type:integration][area:checklists][importance:high][suite:regression][suite:crud] POST /checklists', () => {
  describe('[type:integration][area:checklists][importance:high][suite:regression] CHK-01 - Create a checklist with valid data', () => {
    let fx, res;
    beforeAll(async () => {
      fx = await createChecklistFixture({ withChecklist: false });
      res = await trelloClient.post('/checklists', null, {
        params: buildChecklistPayload({ name: 'QA', idCard: fx.card.id }),
      });
    });
    afterAll(() => cleanupFixture(fx));
    it('Should return a 200 status when a checklist is created with valid data', () => {
      expect(res.status).toBe(200);
      expect(res.status >= 200 && res.status < 300).toBeTruthy();
    });
    it('Should return a JSON response when a checklist is created with valid data', () => {
      expectJson(res);
    });
    it('Should match the checklist schema when a checklist is created with valid data', () => {
      expect(res.data).toEqual(CHECKLIST_SCHEMA);
    });
    it('Should store the sent values on the card board when a checklist is created', () => {
      expect(res.data).toMatchObject({
        name: 'QA',
        idCard: fx.card.id,
        idBoard: fx.board.id,
        checkItems: [],
      });
    });
  });
  describe('[type:integration][area:checklists][importance:high][suite:regression][suite:negative] CHK-09 - Create a checklist without idCard', () => {
    let res;
    beforeAll(async () => {
      res = await trelloClient.post('/checklists', null, {
        params: { name: 'Checklist without card' },
        ...ACCEPT_ANY_STATUS,
      });
    });
    it('Should return status 400 for an invalid idCard when idCard is missing', () => {
      expect(res.status).toBe(400);
      expect(res.data).toMatch(/idcard/i);
    });
  });
  describe('[type:integration][area:checklists][importance:high][suite:regression] CHK-10 - Create a check item in a checklist', () => {
    let fx, res;
    beforeAll(async () => {
      fx = await createChecklistFixture();
      const url = `/checklists/${fx.checklist.id}/checkItems`;
      res = await trelloClient.post(url, null, { params: { name: 'QA item' } });
    });
    afterAll(() => cleanupFixture(fx));
    it('Should return status 200 and JSON when a check item is created with a valid name', () => {
      expect(res.status).toBe(200);
      expectJson(res);
    });
    it('Should store the name as incomplete in the checklist when a check item is created', () => {
      expect(res.data).toMatchObject({
        id: expect.stringMatching(ID),
        name: 'QA item',
        idChecklist: fx.checklist.id,
        state: 'incomplete',
      });
    });
  });
});

describe('[type:integration][area:checklists][importance:high][suite:regression][suite:crud] GET /checklists', () => {
  describe('[type:integration][area:checklists][importance:high][suite:regression] CHK-02 - Get an existing checklist by its ID', () => {
    let fx, res;
    beforeAll(async () => {
      fx = await createChecklistFixture();
      res = await trelloClient.get(`/checklists/${fx.checklist.id}`);
    });
    afterAll(() => cleanupFixture(fx));
    it('Should return status 200 when an existing checklist is requested', () => {
      expect(res.status).toBe(200);
    });
    it('Should return a JSON response when an existing checklist is requested', () => {
      expectJson(res);
    });
    it('Should match the checklist schema when an existing checklist is requested', () => {
      expect(res.data).toEqual(CHECKLIST_SCHEMA);
    });
    it('Should return the precondition values when an existing checklist is requested', () => {
      expect(res.data).toMatchObject({
        id: fx.checklist.id,
        name: HOOK_NAME,
        idCard: fx.card.id,
        idBoard: fx.board.id,
        checkItems: [],
      });
    });
  });
  describe('[type:integration][area:checklists][importance:high][suite:regression][suite:negative] CHK-04 - Get a checklist with a non-existent ID', () => {
    let res;
    beforeAll(async () => {
      res = await trelloClient.get(MISSING_URL, ACCEPT_ANY_STATUS);
    });
    it('Should return status 404 and no checklist when the checklist ID does not exist', () => {
      expect(res.status).toBe(404);
      expect(res.data).toMatch(/the requested resource was not found/i);
      expect(asText(res)).not.toContain('checkItems');
    });
  });
  describe('[type:integration][area:checklists][importance:high][suite:regression][suite:negative] CHK-07 - List the check items of a checklist without items', () => {
    let fx, res;
    beforeAll(async () => {
      fx = await createChecklistFixture();
      res = await trelloClient.get(`/checklists/${fx.checklist.id}/checkItems`);
    });
    afterAll(() => cleanupFixture(fx));
    it('Should return status 200 and an empty JSON array when the checklist has no items', () => {
      expect(res.status).toBe(200);
      expectJson(res);
      expect(res.data).toEqual([]);
    });
  });
  describe('[type:integration][area:checklists][importance:high][suite:regression][suite:negative] CHK-08 - Get an invalid field of a checklist', () => {
    let fx, res;
    beforeAll(async () => {
      fx = await createChecklistFixture();
      const url = `/checklists/${fx.checklist.id}/invalidField`;
      res = await trelloClient.get(url, ACCEPT_ANY_STATUS);
    });
    afterAll(() => cleanupFixture(fx));
    it('Should return status 404 and no checklist when an invalid field is requested', () => {
      expect(res.status).toBe(404);
      expect(asText(res)).not.toContain('checkItems');
    });
  });
});

describe('[type:integration][area:checklists][importance:high][suite:regression][suite:crud] PUT /checklists', () => {
  describe('[type:integration][area:checklists][importance:high][suite:regression] CHK-03 - Update the name of an existing checklist', () => {
    let fx, res, after;
    beforeAll(async () => {
      fx = await createChecklistFixture();
      const url = `/checklists/${fx.checklist.id}`;
      res = await trelloClient.put(url, null, { params: { name: 'Updated' } });
      after = await trelloClient.get(url);
    });
    afterAll(() => cleanupFixture(fx));
    it('Should return status 200 and JSON when the checklist name is updated', () => {
      expect(res.status).toBe(200);
      expectJson(res);
    });
    it('Should return the same checklist with the new name when the name is updated', () => {
      expect(res.data).toEqual(CHECKLIST_SCHEMA);
      expect(res.data).toMatchObject({ id: fx.checklist.id, name: 'Updated' });
    });
    it('Should keep the new name when the checklist is requested after the update', () => {
      expect(after.data.name).toBe('Updated');
    });
  });
  describe('[type:integration][area:checklists][importance:high][suite:regression][suite:negative] CHK-06 - Reject a checklist update with an invalid key', () => {
    let fx, res, after;
    beforeAll(async () => {
      fx = await createChecklistFixture();
      const path = `/checklists/${fx.checklist.id}`;
      // The shared client keeps a caller-provided key and adds the real token.
      res = await trelloClient.put(path, null, {
        params: { key: 'invalid', name: 'X' },
        ...ACCEPT_ANY_STATUS,
      });
      after = await trelloClient.get(path);
    });
    afterAll(() => cleanupFixture(fx));
    it('Should return status 401 and no checklist when the API key is invalid', () => {
      expect(res.status).toBe(401);
      expect(res.data).toMatch(/invalid key/i);
      expect(asText(res)).not.toContain('checkItems');
    });
    it('Should keep the original name when the update is rejected', () => {
      expect(after.data.name).toBe(HOOK_NAME);
    });
  });
});

describe('[type:integration][area:checklists][importance:high][suite:regression][suite:crud] DELETE /checklists', () => {
  describe('[type:integration][area:checklists][importance:high][suite:regression] CHK-05 - Delete an existing checklist', () => {
    let fx, res, after;
    beforeAll(async () => {
      fx = await createChecklistFixture();
      const url = `/checklists/${fx.checklist.id}`;
      res = await trelloClient.delete(url);
      after = await trelloClient.get(url, ACCEPT_ANY_STATUS);
    });
    afterAll(() => cleanupFixture(fx));
    it('Should return status 200 and a JSON object when a checklist is deleted', () => {
      expect(res.status).toBe(200);
      expectJson(res);
      expect(res.data).toEqual(expect.any(Object));
    });
    it('Should return status 404 when a deleted checklist is requested', () => {
      expect(after.status).toBe(404);
      expect(asText(after)).not.toContain('checkItems');
    });
  });
});

// Data-driven POST cases from src/utils/datasets (JSON + seeded factory).
describeDatasets(['checklists', 'checkItems']);
