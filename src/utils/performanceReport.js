const fs = require('node:fs');
const path = require('node:path');
const { summarize } = require('./latencyMetrics');
function createPerformanceReport(profileName, samples, extra = {}) {
  const metrics = summarize(samples);
  return {
    profile: profileName,
    requestedThroughput: extra.requestedThroughput ?? null,
    achievedThroughput: extra.achievedThroughput ?? null,
    statusCounts: extra.statusCounts ?? {},
    rateLimitHeaders: extra.rateLimitHeaders ?? {},
    retry429Count: extra.retry429Count ?? 0,
    httpSamples: extra.httpSamples ?? [],
    ...metrics,
  };
}

function writePerformanceReport(
  report,
  outputFile = 'reports/labels-performance.json'
) {
  const absolute = path.resolve(outputFile);
  fs.mkdirSync(path.dirname(absolute), { recursive: true });
  fs.writeFileSync(absolute, `${JSON.stringify(report, null, 2)}\n`);
  return absolute;
}

module.exports = { createPerformanceReport, writePerformanceReport };
