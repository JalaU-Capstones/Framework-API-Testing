const { boundedProfile } = require('../../../src/utils/loadProfiles');
const {
  writePerformanceReport,
} = require('../../../src/utils/performanceReport');
const { runBoardHttpProfile } = require('./boardHttpPerformance');
const {
  createBoardsPerformanceFixture,
} = require('./boardsPerformanceSupport');

function describeBoardHttpPerformance() {
  jest.setTimeout(45000);
  const selected = process.env.PERFORMANCE_PROFILE;
  const profiles = selected ? [selected] : ['ramp-up', 'spike', 'stress'];
  const describeMockOnly =
    process.env.PERFORMANCE_API_MODE === 'mock' ? describe : describe.skip;
  describeMockOnly(
    '[type:integration][area:boards][importance:medium][suite:performance] Local board HTTP performance',
    () => {
      let fixture;
      beforeAll(async () => {
        fixture = await createBoardsPerformanceFixture();
      });
      afterAll(async () => {
        if (fixture) await fixture.teardown();
      });

      it.each(profiles)(
        'Should measure real local HTTP traffic when running the bounded %s profile',
        async (profileName) => {
          const profile = boundedProfile(profileName);
          const report = await runBoardHttpProfile({
            profileName,
            endpoints: fixture.endpoints,
          });
          const expectedSamples =
            profile.requestsPerStep * profile.rampSteps.length;
          expect(report.totalSamples).toBe(expectedSamples);
          expect(report.method).toBe(
            'process.hrtime.bigint around local trelloClient HTTP calls'
          );
          expect(
            report.stages.map(({ requestedRate }) => requestedRate)
          ).toEqual(profile.rampSteps);
          expect(
            report.stages.every(({ achievedRate }) => achievedRate > 0)
          ).toBe(true);
          expect(report.endpoints.board).toMatchObject({
            minMs: expect.any(Number),
            averageMs: expect.any(Number),
            p95Ms: expect.any(Number),
            p99Ms: expect.any(Number),
            sampleCount: expectedSamples / 2,
          });
          expect(report.endpoints.nested.responseBodyBytes).toBeGreaterThan(
            report.endpoints.board.responseBodyBytes
          );
          expect(report.payloadComparison.nested.bytesDelta).toBeGreaterThan(0);
          process.stdout.write(
            `[board performance] ${JSON.stringify(report)}\n`
          );
          if (process.env.WRITE_BOARD_PERFORMANCE === '1') {
            writePerformanceReport(
              report,
              `reports/boards-http-${profileName}.json`
            );
          }
        }
      );
    }
  );
}

module.exports = { describeBoardHttpPerformance };
