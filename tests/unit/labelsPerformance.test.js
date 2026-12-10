const {
  boundedProfile,
  desiredThroughput,
} = require('../../src/utils/loadProfiles');
const {
  createPerformanceReport,
  writePerformanceReport,
} = require('../../src/utils/performanceReport');

function mockProfile(profileName) {
  const profile = boundedProfile(profileName);
  let rateLimited = false;
  const samples = profile.rampSteps.flatMap((requested, stepIndex) => {
    const throughput = desiredThroughput(profile, stepIndex);
    const stepSamples = [];
    for (let index = 0; index < profile.requestsPerStep; index += 1) {
      const shouldLimit =
        index === 0 &&
        stepIndex === 0 &&
        profileName === 'spike' &&
        !rateLimited;
      if (shouldLimit) rateLimited = true;
      stepSamples.push({
        latencyMs: 25 + stepIndex * 10 + index,
        payloadBytes: 128 + stepIndex * 32,
        requested,
        throughput,
        status: shouldLimit ? 429 : 200,
      });
    }
    return stepSamples;
  });
  return samples;
}

describe('[type:unit][area:labels][importance:medium][suite:performance] Labels load profiles', () => {
  const selectedProfile = process.env.PERFORMANCE_PROFILE;
  const profiles = selectedProfile
    ? [selectedProfile]
    : ['ramp-up', 'spike', 'stress'];
  it.each(profiles)(
    'Should produce bounded deterministic %s metrics',
    (profileName) => {
      const profile = boundedProfile(profileName);
      const samples = mockProfile(profileName);
      const statusCounts = samples.reduce((counts, sample) => {
        counts[sample.status] = (counts[sample.status] || 0) + 1;
        return counts;
      }, {});
      const report = createPerformanceReport(profileName, samples, {
        requestedThroughput: profile.rampSteps.at(-1),
        achievedThroughput: profile.rampSteps.at(-1),
        statusCounts,
        retry429Count: statusCounts[429] || 0,
        rateLimitHeaders: { 'x-rate-limit-labels': profile.requestsPerStep },
      });
      expect(report.sampleCount).toBe(samples.length);
      expect(report.percentileMethod).toBe('nearest-rank');
      expect(report.requestedThroughput).toBeLessThanOrEqual(38);
      expect(report.achievedThroughput).toBeLessThanOrEqual(38);
      expect(report.retry429Count).toBe(profileName === 'spike' ? 1 : 0);
      if (process.env.WRITE_LABELS_PERFORMANCE === '1') {
        writePerformanceReport(
          report,
          `reports/labels-performance-${profileName}.json`
        );
      }
    }
  );
});
