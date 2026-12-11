function percentile(sortedValues, percentileValue) {
  if (sortedValues.length === 0) return null;
  const index = Math.ceil(percentileValue * sortedValues.length) - 1;
  return sortedValues[Math.max(0, index)];
}

function summarize(samples) {
  const latencies = samples
    .map((sample) => sample.latencyMs)
    .filter((value) => Number.isFinite(value))
    .sort((a, b) => a - b);
  const payloadBytes = samples
    .map((sample) => sample.payloadBytes)
    .filter((value) => Number.isFinite(value));
  return {
    minMs: latencies.length ? latencies[0] : null,
    averageMs: latencies.length
      ? latencies.reduce((sum, value) => sum + value, 0) / latencies.length
      : null,
    p95Ms: percentile(latencies, 0.95),
    p99Ms: percentile(latencies, 0.99),
    sampleCount: latencies.length,
    percentileMethod: 'nearest-rank',
    responseBodyBytes: payloadBytes.reduce((sum, value) => sum + value, 0),
  };
}

function responsePayloadBytes(data) {
  if (data === undefined || data === null) return 0;
  if (typeof data === 'string') return Buffer.byteLength(data);
  return Buffer.byteLength(JSON.stringify(data));
}

module.exports = { summarize, responsePayloadBytes, percentile };
