const client = require('../../../src/api/trelloClient');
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

      it('Should persist owned board preferences and nested fields through HTTP', async () => {
        const path = fixture.endpoints[0].path;
        const updated = await client.put(path, null, {
          params: {
            desc: 'Local HTTP update',
            prefs_permissionLevel: 'public',
          },
        });
        expect(updated.status).toBe(200);
        const readback = await client.get(path, {
          params: { lists: 'all', members: 'all' },
        });
        expect(readback.data).toMatchObject({
          id: fixture.board.id,
          desc: 'Local HTTP update',
          closed: false,
          prefs: { permissionLevel: 'public' },
        });
        expect(readback.data.lists).toHaveLength(1);
        expect(typeof readback.data.members[0].username).toBe('string');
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

      it('Should stop with sanitized rate evidence when the local server returns 429', async () => {
        fixture.rateLimitNext();
        const backoffs = [];
        const report = await runBoardHttpProfile({
          profileName: 'ramp-up',
          endpoints: fixture.endpoints,
          maxSamples: 1,
          sleep: async (milliseconds) => {
            backoffs.push(milliseconds);
          },
        });
        expect(report.stopCondition).toBe('http-429');
        expect(report.rateLimit).toMatchObject({
          status: 429,
          error: 'RATE_LIMIT_EXCEEDED',
        });
        expect(report.rateLimit.headers['x-rate-limit-api-token']).toBe(
          '[redacted]'
        );
        expect(backoffs).toContain(report.rateLimit.backoffMs);
        expect(report.rateLimit.backoffMs).toBeGreaterThanOrEqual(10000);
      });

      it('Should stop safely on not-found, sample, latency, and deadline limits', async () => {
        const notFound = await runBoardHttpProfile({
          profileName: 'ramp-up',
          endpoints: [{ name: 'missing', path: '/boards/missing' }],
          maxSamples: 1,
        });
        const bounded = await runBoardHttpProfile({
          profileName: 'ramp-up',
          endpoints: fixture.endpoints,
          maxSamples: 1,
        });
        const slow = await runBoardHttpProfile({
          profileName: 'ramp-up',
          endpoints: fixture.endpoints,
          maxLatencyMs: 0.000001,
        });
        const deadline = await runBoardHttpProfile({
          profileName: 'ramp-up',
          endpoints: fixture.endpoints,
          deadlineMs: 1,
        });
        expect(notFound).toMatchObject({
          stopCondition: 'http-error',
          statusCounts: { 404: 1 },
        });
        expect(bounded.stopCondition).toBe('max-samples');
        expect(slow.stopCondition).toBe('max-latency');
        expect(deadline.stopCondition).toBe('deadline');
      });
    }
  );
}

module.exports = { describeBoardHttpPerformance };
