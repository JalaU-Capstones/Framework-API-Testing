const { randomUUID } = require('node:crypto');
const trelloClient = require('../../../src/api/trelloClient');
const configuration = require('../../../src/config/configuration');
const {
  cleanupOwnedBoards,
  cleanupLabels,
  createTestBoard,
  createTestLabel,
  deleteTestLabel,
} = require('../../../src/hooks');
const { createLabelTestContext } = require('./labelTestContext');

jest.setTimeout(30000);

const ACCEPT_ANY_STATUS = { validateStatus: () => true };
const MISSING_LABEL_ID = '000000000000000000000000';
const LABEL_NAME_LIMIT = 128;
const RUN_ID = randomUUID();
const labelContext = createLabelTestContext({
  cleanupOwnedBoards,
  cleanupLabels,
  createTestBoard,
  createTestLabel,
  deleteTestLabel,
});
let board;

beforeAll(async () => {
  board = await labelContext.createBoard({
    name: `SQE3 TEST-Labels API tests ${RUN_ID}`,
    description: 'Temporary Labels integration test board',
  });
});

afterAll(() => labelContext.cleanup());

describe('[type:integration][area:labels][importance:high][suite:regression][suite:crud] POST /labels', () => {
  it('Should create a label on the configured workspace board when valid fields are provided (LBL-01)', async () => {
    const label = await labelContext.createTrackedLabel(`LBL01-${RUN_ID}`);

    expect(board.idOrganization).toBe(configuration.trelloWorkspaceId);
    expect(label).toMatchObject({
      id: expect.any(String),
      name: `LBL01-${RUN_ID}`,
      color: 'blue',
      idBoard: board.id,
    });
  });

  it('[suite:negative] Should reject label creation when idBoard is omitted (LBL-07)', async () => {
    const response = await trelloClient.post('/labels', null, {
      params: { name: `LBL07-${RUN_ID}`, color: 'blue' },
      ...ACCEPT_ANY_STATUS,
    });
    labelContext.trackUnexpectedLabel(response);

    expect(response.status).toBe(400);
    expect(JSON.stringify(response.data)).not.toBe('');
  });

  it('[suite:negative] Should reject label creation when the color is invalid (LBL-08)', async () => {
    const response = await trelloClient.post('/labels', null, {
      params: {
        idBoard: board.id,
        name: `LBL08-${RUN_ID}`,
        color: 'invalid_color',
      },
      ...ACCEPT_ANY_STATUS,
    });
    labelContext.trackUnexpectedLabel(response);

    expect(response.status).toBe(400);
    expect(JSON.stringify(response.data)).toMatch(/invalid|color/i);
  });

  it('[suite:boundary] Should create a label with the boundary name length (LBL-09)', async () => {
    const label = await labelContext.createTrackedLabel(
      'L'.repeat(LABEL_NAME_LIMIT)
    );

    expect(label.name).toHaveLength(LABEL_NAME_LIMIT);
    expect(label.idBoard).toBe(board.id);
  });
});

describe('[type:integration][area:labels][importance:high][suite:regression][suite:crud] GET /labels', () => {
  it('Should return an existing label by ID (LBL-02)', async () => {
    const label = await labelContext.createTrackedLabel(`LBL02-${RUN_ID}`);
    const response = await trelloClient.get(`/labels/${label.id}`);

    expect(response.status).toBe(200);
    expect(response.data).toMatchObject({
      id: label.id,
      name: label.name,
      idBoard: board.id,
    });
  });

  it('Should return only the requested name field and ID (LBL-04)', async () => {
    const label = await labelContext.createTrackedLabel(`LBL04-${RUN_ID}`);
    const response = await trelloClient.get(`/labels/${label.id}`, {
      params: { fields: 'name' },
    });

    expect(response.status).toBe(200);
    expect(response.data).toMatchObject({ id: label.id, name: label.name });
    expect(response.data).not.toHaveProperty('color');
    expect(response.data).not.toHaveProperty('idBoard');
  });

  it('[suite:negative] Should report a missing label ID (LBL-06)', async () => {
    const response = await trelloClient.get(
      `/labels/${MISSING_LABEL_ID}`,
      ACCEPT_ANY_STATUS
    );

    expect([400, 404]).toContain(response.status);
    expect(JSON.stringify(response.data)).toMatch(
      /not found|invalid|does not exist/i
    );
  });
});

describe('[type:integration][area:labels][importance:high][suite:regression][suite:crud] PUT /labels', () => {
  it('Should update the name and color of an existing label (LBL-03)', async () => {
    const label = await labelContext.createTrackedLabel(`LBL03-${RUN_ID}`);
    const response = await trelloClient.put(`/labels/${label.id}`, null, {
      params: { name: `LBL03-updated-${RUN_ID}`, color: 'green' },
    });

    expect(response.status).toBe(200);
    expect(response.data).toMatchObject({
      id: label.id,
      name: `LBL03-updated-${RUN_ID}`,
      color: 'green',
      idBoard: board.id,
    });
  });
});

describe('[type:integration][area:labels][importance:high][suite:regression][suite:crud] DELETE /labels', () => {
  it('Should delete an existing label and make it unavailable (LBL-05)', async () => {
    const label = await labelContext.createTrackedLabel(`LBL05-${RUN_ID}`);
    await labelContext.deleteTrackedLabel(label.id);
    const lookup = await trelloClient.get(
      `/labels/${label.id}`,
      ACCEPT_ANY_STATUS
    );

    expect([400, 404]).toContain(lookup.status);
  });
});

describe('[type:integration][area:labels][importance:high][suite:regression][suite:e2e][suite:lifecycle] Labels end-to-end lifecycle', () => {
  it('Should create, read, update, and delete a label (LBL-10)', async () => {
    const label = await labelContext.createTrackedLabel(`LBL10-${RUN_ID}`);
    const lookup = await trelloClient.get(`/labels/${label.id}`);
    const update = await trelloClient.put(`/labels/${label.id}`, null, {
      params: { name: `LBL10-updated-${RUN_ID}`, color: 'red' },
    });
    await labelContext.deleteTrackedLabel(label.id);
    const afterDeletion = await trelloClient.get(
      `/labels/${label.id}`,
      ACCEPT_ANY_STATUS
    );

    expect(lookup.status).toBe(200);
    expect(lookup.data.id).toBe(label.id);
    expect(update.data).toMatchObject({
      id: label.id,
      name: `LBL10-updated-${RUN_ID}`,
      color: 'red',
    });
    expect([400, 404]).toContain(afterDeletion.status);
  });
});

require('../datasetSuite').describeDatasets(['labels']);
