const trelloClient = require('../../../src/api/trelloClient');
const {
  expectApiErrorPayload,
  expectCheckItemPayload,
  expectChecklistPayload,
  expectDeletePayload,
  expectJson,
} = require('./checklistAssertions');
const {
  LATENCY_CEILING_MS,
  createChecklistsSuiteSetup,
  timeRequest,
} = require('./checklistsSuiteSetup');

jest.setTimeout(30000);
const ACCEPT_ANY_STATUS = { validateStatus: () => true };
const MISSING_ID = '000000000000000000000000';
const NOT_FOUND = /not found|invalid|does not exist|cannot get/i;
const suite = createChecklistsSuiteSetup('Checklists API tests');
const { checklistContext: ctx, readChecklistName, runId: RUN_ID } = suite;
const { mockMode, describe } = require('../integrationMode')();

if (!mockMode) beforeAll(suite.setup);
if (!mockMode) afterAll(suite.cleanup);

describe('[type:integration][area:checklists][importance:high][suite:regression][suite:crud] POST /checklists', () => {
  it('Should create an empty checklist on the card within the latency ceiling (CHK-01)', async () => {
    const card = ctx.requireCard();
    const name = `CHK01 Release readiness ${RUN_ID}`;
    const { response, elapsedMs } = await timeRequest('POST /checklists', () =>
      trelloClient.post('/checklists', null, {
        params: { name, idCard: card.id },
      })
    );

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
    const checklist = await ctx.createChecklist(`CHK10 Smoke steps ${RUN_ID}`);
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

describe('[type:integration][area:checklists][importance:high][suite:regression][suite:crud] GET /checklists', () => {
  it('Should return the stored checklist by ID within the latency ceiling (CHK-02)', async () => {
    const checklist = ctx.requireReadChecklist();
    const { response, elapsedMs } = await timeRequest(
      'GET /checklists/:id',
      () => trelloClient.get(`/checklists/${checklist.id}`)
    );

    expect(response.status).toBe(200);
    expectJson(response);
    expectChecklistPayload(response.data, {
      id: checklist.id,
      name: readChecklistName,
      idCard: ctx.requireCard().id,
      idBoard: ctx.board.id,
      checkItems: [],
    });
    expect(elapsedMs).toBeLessThanOrEqual(LATENCY_CEILING_MS);
  });

  it('Should return only the value of the requested name field (CHK-11)', async () => {
    const checklist = ctx.requireReadChecklist();
    const response = await trelloClient.get(`/checklists/${checklist.id}/name`);

    expect(response.status).toBe(200);
    expectJson(response);
    expect(response.data).toEqual({ _value: readChecklistName });
  });

  it('Should return an empty array when the checklist has no check items (CHK-07)', async () => {
    const checklist = ctx.requireReadChecklist();
    const response = await trelloClient.get(
      `/checklists/${checklist.id}/checkItems`
    );

    expect(response.status).toBe(200);
    expectJson(response);
    expect(response.data).toEqual([]);
  });

  it('[suite:negative] Should report a checklist ID that does not exist (CHK-04)', async () => {
    const response = await trelloClient.get(
      `/checklists/${MISSING_ID}`,
      ACCEPT_ANY_STATUS
    );

    expect(response.status).toBe(404);
    expectApiErrorPayload(response.data, NOT_FOUND);
  });

  it('[suite:negative] Should reject a field that checklists do not have (CHK-08)', async () => {
    const checklist = ctx.requireReadChecklist();
    const response = await trelloClient.get(
      `/checklists/${checklist.id}/notAChecklistField`,
      ACCEPT_ANY_STATUS
    );

    expect(response.status).toBe(404);
    expectApiErrorPayload(response.data, NOT_FOUND);
  });

  it('[suite:negative] Should report check items of a checklist that does not exist (CHK-12)', async () => {
    const response = await trelloClient.get(
      `/checklists/${MISSING_ID}/checkItems`,
      ACCEPT_ANY_STATUS
    );

    expect([400, 404]).toContain(response.status);
    expectApiErrorPayload(response.data, NOT_FOUND);
  });
});

describe('[type:integration][area:checklists][importance:high][suite:regression][suite:crud] PUT /checklists', () => {
  it('Should rename the checklist and keep the new name (CHK-03)', async () => {
    const checklist = await ctx.createChecklist(`CHK03 Draft ${RUN_ID}`);
    const name = `CHK03 Approved ${RUN_ID}`;
    const { response, elapsedMs } = await timeRequest(
      'PUT /checklists/:id',
      () =>
        trelloClient.put(`/checklists/${checklist.id}`, null, {
          params: { name },
        })
    );
    const lookup = await trelloClient.get(`/checklists/${checklist.id}`);

    expect(response.status).toBe(200);
    expectJson(response);
    expectChecklistPayload(response.data, { id: checklist.id, name });
    expect(lookup.data.name).toBe(name);
    expect(elapsedMs).toBeLessThanOrEqual(LATENCY_CEILING_MS);
  });

  it('[suite:negative] Should reject an update with an invalid API key and keep the name (CHK-06)', async () => {
    const original = `CHK06 Protected ${RUN_ID}`;
    const checklist = await ctx.createChecklist(original);
    // The shared client keeps a caller-provided key and adds the real token.
    const response = await trelloClient.put(
      `/checklists/${checklist.id}`,
      null,
      {
        params: { key: 'invalid', name: `CHK06 Hijacked ${RUN_ID}` },
        ...ACCEPT_ANY_STATUS,
      }
    );
    const lookup = await trelloClient.get(`/checklists/${checklist.id}`);

    expect(response.status).toBe(401);
    expectApiErrorPayload(response.data, /invalid key/i);
    expect(lookup.data.name).toBe(original);
  });

  it('[suite:negative] Should report an update to a checklist that does not exist (CHK-13)', async () => {
    const response = await trelloClient.put(`/checklists/${MISSING_ID}`, null, {
      params: { name: `CHK13 Ghost ${RUN_ID}` },
      ...ACCEPT_ANY_STATUS,
    });

    expect([400, 404]).toContain(response.status);
    expectApiErrorPayload(response.data, NOT_FOUND);
  });
});

describe('[type:integration][area:checklists][importance:high][suite:regression][suite:crud] DELETE /checklists', () => {
  it('Should delete the checklist and make it unavailable (CHK-05)', async () => {
    const checklist = await ctx.createChecklist(`CHK05 Obsolete ${RUN_ID}`);
    const { response, elapsedMs } = await timeRequest(
      'DELETE /checklists/:id',
      () => trelloClient.delete(`/checklists/${checklist.id}`)
    );
    const lookup = await trelloClient.get(
      `/checklists/${checklist.id}`,
      ACCEPT_ANY_STATUS
    );

    expect(response.status).toBe(200);
    expectDeletePayload(response.data);
    expect(lookup.status).toBe(404);
    expect(elapsedMs).toBeLessThanOrEqual(LATENCY_CEILING_MS);
  });

  it('[suite:negative] Should report a delete of a checklist that does not exist (CHK-14)', async () => {
    const response = await trelloClient.delete(
      `/checklists/${MISSING_ID}`,
      ACCEPT_ANY_STATUS
    );

    expect([400, 404]).toContain(response.status);
    expectApiErrorPayload(response.data, NOT_FOUND);
  });
});

describe('[type:integration][area:checklists][importance:high][suite:regression][suite:e2e][suite:lifecycle] Checklists end-to-end flow', () => {
  it('Should create a checklist, add an item, list it by filter and delete it (CHK-15)', async () => {
    const checklist = await ctx.createChecklist(`CHK15 Deploy ${RUN_ID}`);
    const url = `/checklists/${checklist.id}`;
    const item = await trelloClient.post(`${url}/checkItems`, null, {
      params: { name: 'Run database migration', checked: true },
    });
    const filtered = (filter) =>
      trelloClient.get(`${url}/checkItems`, { params: { filter } });
    const [items, hidden] = await Promise.all([
      filtered('all'),
      filtered('none'),
    ]);
    const lookup = await trelloClient.get(url);
    const deletion = await trelloClient.delete(url);
    const afterDeletion = await trelloClient.get(url, ACCEPT_ANY_STATUS);

    expectCheckItemPayload(item.data, {
      idChecklist: checklist.id,
      state: 'complete',
    });
    expect(items.data).toHaveLength(1);
    expect(hidden.data).toEqual([]);
    expectCheckItemPayload(items.data[0], { id: item.data.id });
    expectChecklistPayload(lookup.data, { id: checklist.id });
    expect(lookup.data.checkItems.map(({ id }) => id)).toEqual([item.data.id]);
    expect(deletion.status).toBe(200);
    expect(afterDeletion.status).toBe(404);
  });
});

if (!mockMode)
  require('../datasetSuite').describeDatasets(['checklists', 'checkItems']);
require('./checklistsScopeSuite').describeChecklistsScope();
