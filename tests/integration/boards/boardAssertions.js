const ID = /^[0-9a-f]{24}$/i;

const BOARD_SCHEMA = expect.objectContaining({
  id: expect.stringMatching(ID),
  name: expect.any(String),
  desc: expect.any(String),
  closed: expect.any(Boolean),
  idOrganization: expect.stringMatching(ID),
  url: expect.stringMatching(/^https:\/\//),
});
const LIST_SCHEMA = expect.objectContaining({
  id: expect.stringMatching(ID),
  name: expect.any(String),
  idBoard: expect.stringMatching(ID),
  closed: expect.any(Boolean),
  pos: expect.any(Number),
});

const MAX_REQUEST_LATENCY_MS = 5000;

async function measureRequest(caseId, operation) {
  const startedAt = performance.now();
  const response = await operation();
  const elapsedMs = performance.now() - startedAt;
  process.stdout.write(
    `${caseId} request latency: ${elapsedMs.toFixed(1)} ms\n`
  );
  expect(elapsedMs).toBeLessThanOrEqual(MAX_REQUEST_LATENCY_MS);
  return response;
}

function expectJson(response) {
  expect(response.headers['content-type']).toEqual(
    expect.stringContaining('application/json')
  );
}

function expectApiError(response, statuses) {
  expect(statuses).toContain(response.status);
  if (typeof response.data === 'string') {
    expect(response.data).toMatch(/\S/);
  } else {
    expect(response.data).toEqual(
      expect.objectContaining({ message: expect.stringMatching(/\S/) })
    );
  }
}

function expectSuccess(response, schema = BOARD_SCHEMA) {
  expect(response.status).toBe(200);
  expectJson(response);
  expect(response.data).toEqual(schema);
}

function expectRunOwnedBoard(response, expected) {
  expectSuccess(response);
  expect(response.data).toMatchObject(expected);
  expect(response.data.name).toMatch(/\[run:[0-9a-f]{8}\]$/);
}

function expectBoardLifecycle(result, name, workspaceId) {
  const { id, name: createdName } = result.created.data;

  for (const response of [result.created, result.retrieved]) {
    expectRunOwnedBoard(response, { id, name: createdName, closed: false });
  }

  expect(result.created.data.idOrganization).toBe(workspaceId);

  for (const response of [result.updated, result.persisted]) {
    expectSuccess(response);
    expect(response.data).toMatchObject({
      id,
      name: `${name} updated`,
      desc: 'E2E updated description',
    });
  }

  expect(result.removed.status).toBe(200);
  expectJson(result.removed);
  expect(result.missing.status).toBe(404);
}

module.exports = {
  BOARD_SCHEMA,
  LIST_SCHEMA,
  expectBoardLifecycle,
  expectApiError,
  expectJson,
  measureRequest,
  expectRunOwnedBoard,
  expectSuccess,
};
