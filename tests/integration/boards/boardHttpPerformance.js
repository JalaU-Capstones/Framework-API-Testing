const {
  createPerformanceReport,
} = require('../../../src/utils/performanceReport');
const { responsePayloadBytes } = require('../../../src/utils/latencyMetrics');
const { rateLimitReport } = require('./boardHttpPerformanceLimits');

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
module.exports = { requestSample, runStage };
