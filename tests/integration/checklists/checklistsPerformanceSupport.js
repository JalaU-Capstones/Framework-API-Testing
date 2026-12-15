const trelloClient = require('../../../src/api/trelloClient');
const { boundedProfile } = require('../../../src/utils/loadProfiles');
const { percentile, summarize } = require('../../../src/utils/latencyMetrics');
const { recordHeaders } = require('../../../src/utils/outboundScheduler');
const { rateLimitBackoffMs } = require('../../../src/utils/rateLimitCooldown');
const {
  createPerformanceReport,
  writePerformanceReport,
} = require('../../../src/utils/performanceReport');
const {
  failCase,
  registerCase,
  resolveCase,
} = require('../../../src/utils/dependencySoftStop');

// timed(): same latency boundary as labels and cards (process.hrtime around
// the client call). payloadBytes is the UTF-8 size of the raw body before
// JSON parsing; wireBytes is Content-Length when the body was not compressed.
function parseBody(raw) {
  if (typeof raw !== 'string') return raw;
  try {
    return JSON.parse(raw);
  } catch {
    return raw;
  }
}

function rawByteLength(raw) {
  if (raw === undefined || raw === null) return 0;
  return Buffer.byteLength(typeof raw === 'string' ? raw : JSON.stringify(raw));
}

async function timed(request) {
  const { method = 'GET', url, endpoint = url, params, data } = request;
  let payloadBytes = 0;
  const config = {
    method,
    url,
    params,
    data,
    validateStatus: () => true,
    transformRequest: trelloClient.defaults.transformRequest,
    transformResponse: [
      (raw) => {
        payloadBytes = rawByteLength(raw);
        return parseBody(raw);
      },
    ],
  };
  const sample = { method: method.toUpperCase(), endpoint };
  const startedAt = process.hrtime.bigint();
  const elapsed = () => Number(process.hrtime.bigint() - startedAt) / 1_000_000;
  // Network errors propagate, as in the labels and cards suites.
  const response = await trelloClient.request(config);
  const latencyMs = elapsed();
  const encoding = response.headers?.['content-encoding'];
  const length = Number(response.headers?.['content-length']);
  return {
    ...sample,
    status: response.status,
    latencyMs,
    payloadBytes,
    wireBytes: !encoding && Number.isFinite(length) ? length : null,
    pacingCategory: response.config?.__outbound?.category ?? null,
    headers: recordHeaders(response.headers || {}),
    data: response.data,
  };
}

// Same loop as labels and cards: `requestsPerStep` requests in mock mode, a
// fixed live cap otherwise. The first 429 stops the profile and the backoff
// from the rate headers is reported.
async function runProfile({ profileName, mockMode, liveCap, sendRequest }) {
  const profile = boundedProfile(profileName);
  const count = mockMode ? profile.requestsPerStep : liveCap;
  const samples = [];
  let rateLimit = null;
  for (let index = 0; index < count && !rateLimit; index += 1) {
    const sample = await sendRequest(index);
    samples.push(sample);
    if (sample.status === 429) {
      rateLimit = {
        sequence: index,
        backoffMs: rateLimitBackoffMs(sample.headers || {}),
      };
    }
  }
  return {
    profile: profileName,
    mode: mockMode ? 'mock' : 'live',
    requestedThroughput: count,
    achievedThroughput: samples.length,
    samples,
    stoppedOn429: Boolean(rateLimit),
    rateLimit,
  };
}

function countBy(items, key) {
  return items.reduce((counts, item) => {
    counts[item[key]] = (counts[item[key]] || 0) + 1;
    return counts;
  }, {});
}

// Latency and payload per endpoint, so like endpoints can be compared.
function summarizeByEndpoint(samples) {
  const groups = {};
  for (const sample of samples) {
    const key = `${sample.method} ${sample.endpoint}`;
    (groups[key] ||= []).push(sample);
  }
  return Object.fromEntries(
    Object.entries(groups).map(([key, group]) => {
      const bytes = group
        .map((sample) => sample.payloadBytes)
        .filter(Number.isFinite)
        .sort((a, b) => a - b);
      const metrics = summarize(group);
      delete metrics.responseBodyBytes;
      return [
        key,
        {
          ...metrics,
          statusCounts: countBy(group, 'status'),
          payloadBytes: {
            min: bytes[0] ?? null,
            average: bytes.length
              ? bytes.reduce((sum, value) => sum + value, 0) / bytes.length
              : null,
            p95: percentile(bytes, 0.95),
            max: bytes.at(-1) ?? null,
          },
        },
      ];
    })
  );
}

const FIXTURE_CASE = 'checklists:scope-fixture';
// Live requests are paced (>= 1 s each), so a long case needs headroom.
const CASE_TIMEOUT_MS = 180000;

const MEASUREMENT_BOUNDARIES = Object.freeze({
  latency:
    'Elapsed ms around each client call (process.hrtime), as in the labels and cards suites.',
  excludedFromLatency:
    'Board/list/card fixture setup and per-profile cleanup. They still count toward quota (fixtureRequests, cleanupRequests).',
  payloadBytes:
    'UTF-8 bytes of the decoded response body as received, measured before JSON parsing.',
  wireBytes:
    'Content-Length when the response was not compressed, otherwise null.',
  percentiles: 'nearest-rank over successful latency samples',
});

// Only fields that are safe to publish: no URLs with key/token, no bodies.
function publicSample(sample) {
  const keys = [
    'method',
    'endpoint',
    'status',
    'latencyMs',
    'payloadBytes',
    'wireBytes',
    'pacingCategory',
    'headers',
  ];
  return Object.fromEntries(keys.map((key) => [key, sample[key] ?? null]));
}

function buildChecklistReport(run, extra = {}) {
  const statusCounts = countBy(run.samples, 'status');
  const lastHeaders = run.samples.at(-1)?.headers || {};
  const report = createPerformanceReport(run.profile, run.samples, {
    requestedThroughput: run.requestedThroughput,
    achievedThroughput: run.achievedThroughput,
    statusCounts,
    rateLimitHeaders: lastHeaders,
    retry429Count: statusCounts[429] || 0,
    httpSamples: run.samples.map(publicSample),
  });
  return {
    module: 'checklists',
    ...report,
    mode: run.mode,
    stoppedOn429: run.stoppedOn429,
    rateLimit: run.rateLimit,
    perEndpoint: summarizeByEndpoint(run.samples),
    measurementBoundaries: MEASUREMENT_BOUNDARIES,
    ...extra,
  };
}

function maybeWriteReport(report, fileName) {
  if (process.env.WRITE_CHECKLISTS_PERFORMANCE !== '1') return null;
  return writePerformanceReport(report, `reports/${fileName}`);
}

// Soft stop: the shared fixture is the prerequisite of every dependent case.
// A blocked case throws before sending any request, so it is reported as
// failed with the prerequisite diagnostic and never as passed.
function registerFixtureCase(scope) {
  registerCase(FIXTURE_CASE);
  if (scope.fixture.error) {
    failCase(FIXTURE_CASE, scope.fixture.error.message);
  }
}

function requireFixture(caseId) {
  registerCase(caseId, { prerequisites: [FIXTURE_CASE] });
  const state = resolveCase(caseId);
  if (state.status === 'blocked') {
    throw new Error(`BLOCKED ${caseId}: ${state.diagnostic}`);
  }
  return state;
}

module.exports = {
  runProfile,
  summarizeByEndpoint,
  timed,
  CASE_TIMEOUT_MS,
  FIXTURE_CASE,
  MEASUREMENT_BOUNDARIES,
  buildChecklistReport,
  maybeWriteReport,
  publicSample,
  registerFixtureCase,
  requireFixture,
};
