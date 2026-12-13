const {
  createPerformanceReport,
} = require('../../../src/utils/performanceReport');
const { responsePayloadBytes } = require('../../../src/utils/latencyMetrics');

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
  requestedRate,
  sampleCount,
  deadlineAt,
  sleep,
  nextStart,
}) {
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
    break;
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
