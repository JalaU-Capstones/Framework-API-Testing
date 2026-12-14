const trelloClient = require('../../../src/api/trelloClient');
const { deletedFixture } = require('../deletedFixture');
const {
  expectApiErrorPayload,
  expectDeletePayload,
  expectLabelPayload,
} = require('./labelAssertions');
const { createLabelsSuiteSetup } = require('./labelsSuiteSetup');
const {
  summarize,
  responsePayloadBytes,
} = require('../../../src/utils/latencyMetrics');

jest.setTimeout(30000);

const ACCEPT_ANY_STATUS = { validateStatus: () => true };
const MISSING_LABEL_ID = '000000000000000000000000';
const LABEL_NAME_LIMIT = 128;
const { mockMode, describe } = require('../integrationMode')();
const {
  labelContext,
  runId: RUN_ID,
  setup,
  cleanup,
} = createLabelsSuiteSetup('Labels API tests');

if (!mockMode) {
  beforeAll(setup);
  afterAll(cleanup);
}

describe('[type:integration][area:labels][importance:high][suite:regression][suite:crud] POST /labels', () => {
  it('Should create a label on the configured workspace board when valid fields are provided (LBL-01)', async () => {
    const targetBoard = labelContext.requireBoard();
    const label = await labelContext.createTrackedLabel(`LBL01-${RUN_ID}`);

    expect(targetBoard.idOrganization).toBe(process.env.TRELLO_WORKSPACE_ID);
    expectLabelPayload(label, {
      name: `LBL01-${RUN_ID}`,
      color: 'blue',
      idBoard: targetBoard.id,
    });
  });

  it('[suite:negative] Should reject label creation when idBoard is omitted (LBL-07)', async () => {
    const response = await trelloClient.post('/labels', null, {
      params: { name: `LBL07-${RUN_ID}`, color: 'blue' },
      ...ACCEPT_ANY_STATUS,
    });
    labelContext.trackUnexpectedLabel(response);

    expect([400, 404]).toContain(response.status);
    expectApiErrorPayload(response.data, /invalid id|idBoard|board|required/i);
  });

  it('[suite:negative] Should reject label creation when the name is omitted (LBL-11)', async () => {
    const targetBoard = labelContext.requireBoard();
    const response = await trelloClient.post('/labels', null, {
      params: { idBoard: targetBoard.id, color: 'blue' },
      ...ACCEPT_ANY_STATUS,
    });
    labelContext.trackUnexpectedLabel(response);

    expect([400, 404]).toContain(response.status);
    expectApiErrorPayload(response.data, /name|required/i);
  });

  it('[suite:negative] Should reject label creation when the color is invalid (LBL-08)', async () => {
    const targetBoard = labelContext.requireBoard();
    const response = await trelloClient.post('/labels', null, {
      params: {
        idBoard: targetBoard.id,
        name: `LBL08-${RUN_ID}`,
        color: 'invalid_color',
      },
      ...ACCEPT_ANY_STATUS,
    });
    labelContext.trackUnexpectedLabel(response);

    expect([400, 404]).toContain(response.status);
    expectApiErrorPayload(response.data, /invalid|color/i);
  });

  it('[suite:boundary] Should create a label with the boundary name length (LBL-09)', async () => {
    const targetBoard = labelContext.requireBoard();
    const label = await labelContext.createTrackedLabel(
      'L'.repeat(LABEL_NAME_LIMIT)
    );

    expectLabelPayload(label, {
      name: 'L'.repeat(LABEL_NAME_LIMIT),
      color: 'blue',
      idBoard: targetBoard.id,
    });
  });
});

describe('[type:integration][area:labels][importance:high][suite:regression][suite:crud] GET /labels', () => {
  it('Should return a complete label payload by ID within the 5,000 ms latency ceiling (LBL-02)', async () => {
    const label = await labelContext.createTrackedLabel(`LBL02-${RUN_ID}`);
    const startedAt = performance.now();
    const response = await trelloClient.get(`/labels/${label.id}`);
    const elapsedMs = performance.now() - startedAt;
    process.stdout.write(
      `[labels latency] GET /labels/:id ${elapsedMs.toFixed(2)} ms\n`
    );
    const metrics = summarize([
      {
        latencyMs: elapsedMs,
        payloadBytes: responsePayloadBytes(response.data),
      },
    ]);
    process.stdout.write(
      `[labels metrics] ${JSON.stringify(metrics)}; latency excludes setup/cleanup\n`
    );

    expect(response.status).toBe(200);
    expectLabelPayload(response.data, {
      id: label.id,
      name: label.name,
      color: 'blue',
      idBoard: label.idBoard,
    });
    expect(elapsedMs).toBeLessThanOrEqual(5000);
  });

  it('Should return only the requested name field and ID (LBL-04)', async () => {
    const label = await labelContext.createTrackedLabel(`LBL04-${RUN_ID}`);
    const response = await trelloClient.get(`/labels/${label.id}`, {
      params: { fields: 'name' },
    });

    expect(response.status).toBe(200);
    expect(response.data).toEqual({ id: label.id, name: label.name });
    expect(typeof response.data.id).toBe('string');
    expect(typeof response.data.name).toBe('string');
    expect(response.data).not.toHaveProperty('color');
    expect(response.data).not.toHaveProperty('idBoard');
  });

  it('[suite:negative] Should report a missing label ID (LBL-06)', async () => {
    const response = await trelloClient.get(
      `/labels/${MISSING_LABEL_ID}`,
      ACCEPT_ANY_STATUS
    );

    expect([400, 404]).toContain(response.status);
    expectApiErrorPayload(response.data, /not found|invalid|does not exist/i);
  });
});

describe('[type:integration][area:labels][importance:high][suite:regression][suite:crud] PUT /labels', () => {
  it('Should update the name and color of an existing label (LBL-03)', async () => {
    const targetBoard = labelContext.requireBoard();
    const label = await labelContext.createTrackedLabel(`LBL03-${RUN_ID}`);
    const response = await trelloClient.put(`/labels/${label.id}`, null, {
      params: { name: `LBL03-updated-${RUN_ID}`, color: 'green' },
    });

    expect(response.status).toBe(200);
    expectLabelPayload(response.data, {
      id: label.id,
      name: `LBL03-updated-${RUN_ID}`,
      color: 'green',
      idBoard: targetBoard.id,
    });
  });

  it('[suite:negative] Should report an invalid label ID when updating (LBL-13)', async () => {
    const id = await deletedFixture('labels', () =>
      labelContext.createTrackedLabel(`LBL13-deleted-${RUN_ID}`)
    );
    const response = await trelloClient.put(`/labels/${id}`, null, {
      params: { name: `LBL13-${RUN_ID}` },
      ...ACCEPT_ANY_STATUS,
    });

    expect([400, 404]).toContain(response.status);
    expectApiErrorPayload(response.data, /not found|invalid|does not exist/i);
  });
});

describe('[type:integration][area:labels][importance:high][suite:regression][suite:crud] DELETE /labels', () => {
  it('Should delete an existing label and make it unavailable (LBL-05)', async () => {
    const label = await labelContext.createTrackedLabel(`LBL05-${RUN_ID}`);
    const response = await trelloClient.delete(
      `/labels/${label.id}`,
      ACCEPT_ANY_STATUS
    );
    expect(response.status).toBe(200);
    expectDeletePayload(response.data);
    labelContext.forgetLabel(label.id);

    const lookup = await trelloClient.get(
      `/labels/${label.id}`,
      ACCEPT_ANY_STATUS
    );

    expect([400, 404]).toContain(lookup.status);
    expectApiErrorPayload(lookup.data, /not found|invalid|does not exist/i);
  });
});

describe('[type:integration][area:labels][importance:high][suite:regression][suite:e2e][suite:lifecycle] Labels end-to-end lifecycle', () => {
  it('Should create, read, update, and delete a label (LBL-10)', async () => {
    const label = await labelContext.createTrackedLabel(`LBL10-${RUN_ID}`);
    const lookup = await trelloClient.get(`/labels/${label.id}`);
    const targetBoard = labelContext.requireBoard();
    const update = await trelloClient.put(`/labels/${label.id}`, null, {
      params: { name: `LBL10-updated-${RUN_ID}`, color: 'red' },
    });
    const deletion = await trelloClient.delete(
      `/labels/${label.id}`,
      ACCEPT_ANY_STATUS
    );
    if (deletion.status === 200) {
      labelContext.forgetLabel(label.id);
    }
    const afterDeletion = await trelloClient.get(
      `/labels/${label.id}`,
      ACCEPT_ANY_STATUS
    );

    expect(lookup.status).toBe(200);
    expectLabelPayload(lookup.data, {
      id: label.id,
      name: label.name,
      color: 'blue',
      idBoard: targetBoard.id,
    });
    expect(update.status).toBe(200);
    expectLabelPayload(update.data, {
      id: label.id,
      name: `LBL10-updated-${RUN_ID}`,
      color: 'red',
      idBoard: targetBoard.id,
    });
    expect(deletion.status).toBe(200);
    expectDeletePayload(deletion.data);
    expect([400, 404]).toContain(afterDeletion.status);
    expectApiErrorPayload(
      afterDeletion.data,
      /not found|invalid|does not exist/i
    );
  });
});

if (!mockMode) require('../datasetSuite').describeDatasets(['labels']);
require('./labelsPerformanceSupport').describeLabelsPerformance();
