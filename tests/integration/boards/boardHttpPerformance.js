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
async function runStage({ config, requestedRate, nextStart }) {
  const samples = [];
  const stopCondition = null;
  const rateLimit = null;
  const report = createPerformanceReport(config.profileName, samples, {
    requestedThroughput: requestedRate,
    achievedThroughput: 0,
  });
  return { samples, nextStart, stopCondition, rateLimit, report };
}
module.exports = { requestSample, runStage };
