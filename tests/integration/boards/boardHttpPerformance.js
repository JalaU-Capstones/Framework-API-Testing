const { desiredThroughput } = require('../../../src/utils/loadProfiles');
const {
  createPerformanceReport,
} = require('../../../src/utils/performanceReport');
const { responsePayloadBytes } = require('../../../src/utils/latencyMetrics');
const {
  rateLimitReport,
  validateRun,
} = require('./boardHttpPerformanceLimits');

const monotonicMs = () => Number(process.hrtime.bigint()) / 1e6;

async function requestSample(endpoint, client, requestStarted) {
  try {
    const response = await client.get(endpoint.path, {
      params: endpoint.params,
    });
    return {
      response,
      sample: {
        endpoint: endpoint.name,
        status: response.status,
        latencyMs: Math.max(0, monotonicMs() - requestStarted),
        payloadBytes: responsePayloadBytes(response.data),
      },
    };
  } catch {
    return {
      transportError: true,
      sample: {
        endpoint: endpoint.name,
        status: 0,
        latencyMs: Math.max(0, monotonicMs() - requestStarted),
        payloadBytes: 0,
      },
    };
  }
}

async function runStage({
  config,
  endpoints,
  client,
  requestedRate,
  sampleCount,
  deadlineAt,
  sleep,
  nextStart,
}) {
  const intervalMs = 1000 / requestedRate;
  const startedAt = monotonicMs();
  const samples = [];
  let stopCondition = null;
  let rateLimit = null;

  for (let index = 0; index < config.profile.requestsPerStep; index += 1) {
    if (sampleCount + samples.length >= config.maxSamples) {
      stopCondition = 'max-samples';
      break;
    }
    const delay = Math.max(0, nextStart - monotonicMs());
    if (monotonicMs() + delay >= deadlineAt) {
      stopCondition = 'deadline';
      break;
    }
    if (delay) await sleep(delay);
    if (monotonicMs() >= deadlineAt) {
      stopCondition = 'deadline';
      break;
    }

    const endpoint =
      endpoints[(sampleCount + samples.length) % endpoints.length];
    const requestStarted = monotonicMs();
    const result = await requestSample(endpoint, client, requestStarted);
    samples.push(result.sample);
    if (result.transportError) {
      stopCondition = 'transport-error';
      break;
    }
    if (result.response.status === 429) {
      stopCondition = 'http-429';
      rateLimit = rateLimitReport(result.response, intervalMs);
      await sleep(rateLimit.backoffMs);
      break;
    }
    if (result.response.status < 200 || result.response.status >= 300) {
      stopCondition = 'http-error';
      break;
    }
    if (result.sample.latencyMs > config.maxLatencyMs) {
      stopCondition = 'max-latency';
      break;
    }
    if (monotonicMs() >= deadlineAt) {
      stopCondition = 'deadline';
      break;
    }
    nextStart = requestStarted + intervalMs;
  }

  const elapsedMs = Math.max(0, monotonicMs() - startedAt);
  const achievedRate = elapsedMs ? (samples.length * 1000) / elapsedMs : 0;
  return {
    samples,
    nextStart,
    stopCondition,
    rateLimit,
    report: {
      ...createPerformanceReport(config.profileName, samples, {
        requestedThroughput: requestedRate,
        achievedThroughput: achievedRate,
      }),
      requestedRate,
      achievedRate,
      elapsedMs,
    },
  };
}

function buildReport({
  config,
  endpoints,
  samples,
  stages,
  startedAt,
  stopCondition,
  rateLimit,
}) {
  const statusCounts = samples.reduce((counts, sample) => {
    counts[sample.status] = (counts[sample.status] || 0) + 1;
    return counts;
  }, {});
  const endpointReports = Object.fromEntries(
    endpoints.map(({ name }) => {
      const endpointSamples = samples.filter(
        (sample) => sample.endpoint === name
      );
      return [
        name,
        createPerformanceReport(config.profileName, endpointSamples),
      ];
    })
  );
  const baseline = endpointReports[endpoints[0].name];
  const payloadComparison = Object.fromEntries(
    endpoints.map(({ name }) => [
      name,
      {
        baseline: endpoints[0].name,
        bytesDelta:
          endpointReports[name].responseBodyBytes - baseline.responseBodyBytes,
        latencyDeltaMs:
          (endpointReports[name].averageMs || 0) - (baseline.averageMs || 0),
      },
    ])
  );
  const elapsedMs = Math.max(0, monotonicMs() - startedAt);
  return {
    profile: config.profileName,
    method: 'process.hrtime.bigint around local trelloClient HTTP calls',
    requestedRate: stages.at(-1)?.requestedRate ?? 0,
    achievedRate: elapsedMs ? (samples.length * 1000) / elapsedMs : 0,
    elapsedMs,
    totalSamples: samples.length,
    statusCounts,
    stages,
    endpoints: endpointReports,
    payloadComparison,
    stopCondition,
    rateLimit,
  };
}

async function runBoardHttpProfile(options) {
  const config = validateRun(options);
  const client = require('../../../src/api/trelloClient');
  const startedAt = monotonicMs();
  const deadlineAt = startedAt + config.deadlineMs;
  const samples = [];
  const stages = [];
  let stopCondition = 'profile-complete';
  let rateLimit = null;
  let nextStart = startedAt;
  const sleep =
    options.sleep ||
    ((ms) => new Promise((resolve) => setTimeout(resolve, ms)));

  for (let step = 0; step < config.profile.rampSteps.length; step += 1) {
    const stage = await runStage({
      config,
      endpoints: options.endpoints,
      client,
      requestedRate: desiredThroughput(config.profile, step),
      sampleCount: samples.length,
      deadlineAt,
      sleep,
      nextStart,
    });
    samples.push(...stage.samples);
    stages.push(stage.report);
    nextStart = stage.nextStart;
    if (stage.stopCondition) {
      stopCondition = stage.stopCondition;
      rateLimit = stage.rateLimit;
      break;
    }
  }
  return buildReport({
    config,
    endpoints: options.endpoints,
    samples,
    stages,
    startedAt,
    stopCondition,
    rateLimit,
  });
}

module.exports = { buildReport, requestSample, runBoardHttpProfile, runStage };
