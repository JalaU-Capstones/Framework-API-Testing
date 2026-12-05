/* eslint-env jest */
const { performance } = require('node:perf_hooks');

const ID = /^[0-9a-f]{24}$/i;

const MISSING_CARD_ID = '000000000000000000000000';
const MALFORMED_ID = 'not-a-valid-id';

const ACCEPT_ANY_STATUS = {
  validateStatus: () => true,
};

const LATENCY_CEILING_MS = 5000;

const CARD_SCHEMA = expect.objectContaining({
  id: expect.stringMatching(ID),
  name: expect.any(String),
  desc: expect.any(String),
  closed: expect.any(Boolean),
  idList: expect.stringMatching(ID),
  idBoard: expect.stringMatching(ID),
  pos: expect.any(Number),
  shortUrl: expect.any(String),
  dateLastActivity: expect.any(String),
  idMembers: expect.any(Array),
  labels: expect.any(Array),
});

const measurements = [];

async function timed(label, request) {
  if (typeof request !== 'function') {
    throw new TypeError(`timed("${label}") requires a request callback`);
  }

  const start = performance.now();

  try {
    const response = await request();
    const elapsedMs = Math.round(performance.now() - start);

    measurements.push({
      request: label,
      elapsedMs,
    });

    return {
      response,
      elapsedMs,
    };
  } catch (error) {
    const elapsedMs = Math.round(performance.now() - start);

    measurements.push({
      request: label,
      elapsedMs,
      failed: true,
    });

    throw error;
  }
}

function reportLatency() {
  if (measurements.length === 0) {
    process.stdout.write('\nCards latency: no requests measured.\n');
    return;
  }

  const rows = measurements.map(
    ({ request, elapsedMs, failed }) =>
      `${request}: ${elapsedMs} ms${failed ? ' (failed)' : ''}`
  );

  process.stdout.write(
    ['', `Cards latency (ceiling ${LATENCY_CEILING_MS} ms)`, ...rows, ''].join(
      '\n'
    )
  );
}

function extractErrorMessage(data) {
  if (typeof data === 'string') return data;
  if (data && typeof data.message === 'string') return data.message;
  return '';
}

function expectNotACard(data) {
  expect(data).not.toEqual(
    expect.objectContaining({ idList: expect.any(String) })
  );
  expect(data).not.toEqual(
    expect.objectContaining({ idBoard: expect.any(String) })
  );
  expect(data).not.toEqual(CARD_SCHEMA);
}

module.exports = {
  ID,
  MISSING_CARD_ID,
  MALFORMED_ID,
  ACCEPT_ANY_STATUS,
  LATENCY_CEILING_MS,
  CARD_SCHEMA,
  extractErrorMessage,
  expectNotACard,
  timed,
  reportLatency,
};
