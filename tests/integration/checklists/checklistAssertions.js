const {
  RESPONSE_SCHEMAS,
  validateSchema,
} = require('../../../src/utils/datasets/responseSchemas');

const TRELLO_ID = /^[0-9a-f]{24}$/;

// validateSchema collects every mismatch before the assertion runs, so a
// broken payload reports all wrong fields at once (soft check) and the test
// still fails on the first expect (hard stop).
function expectSchema(payload, schemaName) {
  expect(validateSchema(payload, RESPONSE_SCHEMAS[schemaName])).toEqual([]);
}

function expectJson(response) {
  expect(response.headers['content-type']).toMatch(/application\/json/);
}

function expectChecklistPayload(payload, expected) {
  expectSchema(payload, 'checklist');
  expect(payload.id).toMatch(TRELLO_ID);
  expect(payload.idCard).toMatch(TRELLO_ID);
  expect(payload.idBoard).toMatch(TRELLO_ID);
  payload.checkItems.forEach((item) => expectSchema(item, 'checkItem'));
  expect(payload).toMatchObject(expected);
}

function expectCheckItemPayload(payload, expected) {
  expectSchema(payload, 'checkItem');
  expect(payload.id).toMatch(TRELLO_ID);
  expect(['complete', 'incomplete']).toContain(payload.state);
  expect(payload).toMatchObject(expected);
}

// Trello answers errors as text/plain or as { message } JSON. Some bodies
// echo the request URL with key and token, so the text is checked as a
// boolean and never printed in the assertion output.
function expectApiErrorPayload(payload, messagePattern) {
  expectSchema(payload, 'error');
  const text = typeof payload === 'string' ? payload : payload.message;
  expect(messagePattern.test(text)).toBe(true);
  expect(JSON.stringify(payload)).not.toContain('checkItems');
}

function expectDeletePayload(payload) {
  expect(payload).toEqual({ limits: {} });
}

module.exports = {
  expectApiErrorPayload,
  expectCheckItemPayload,
  expectChecklistPayload,
  expectDeletePayload,
  expectJson,
};
