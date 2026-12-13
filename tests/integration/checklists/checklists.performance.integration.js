const { deleteTestChecklist } = require('../../../src/hooks');
const { trackCreated } = require('../../../src/hooks/hookUtils');
const { boundedProfile } = require('../../../src/utils/loadProfiles');
const {
  failCase,
  registerCase,
  resolveCase,
} = require('../../../src/utils/dependencySoftStop');
const {
  CASE_TIMEOUT_MS,
  buildChecklistReport,
  runProfile,
  timed,
  maybeWriteReport,
  requireFixture,
} = require('./checklistsPerformanceSupport');

// Labels and cards send a fixed 8 requests per live profile. Checklists send
// 7 so that, with the cleanup DELETE, a profile stays at Laura's 8 per 10 s.
const LIVE_CAP = 7;

// Rotating mix after the create: nested write, reads and an update.
const OPERATIONS = [
  (id) => ({
    method: 'POST',
    url: `/checklists/${id}/checkItems`,
    endpoint: '/checklists/{id}/checkItems',
    params: { name: 'Load item' },
  }),
  (id) => ({ url: `/checklists/${id}`, endpoint: '/checklists/{id}' }),
  (id) => ({
    url: `/checklists/${id}/checkItems`,
    endpoint: '/checklists/{id}/checkItems',
  }),
  (id) => ({
    method: 'PUT',
    url: `/checklists/${id}`,
    endpoint: '/checklists/{id}',
    params: { name: 'Load checklist (updated)' },
  }),
  (id) => ({
    url: `/checklists/${id}/name`,
    endpoint: '/checklists/{id}/name',
  }),
];

function registerChecklistPerformanceTests(scope) {
  async function runChecklistProfile(profileName, { onSample } = {}) {
    const { cardId } = scope.requireEnv();
    let checklistId;
    let cleanupRequests = 0;
    try {
      const run = await runProfile({
        profileName,
        mockMode: scope.mockMode,
        liveCap: LIVE_CAP,
        sendRequest: async (sequence) => {
          onSample?.(sequence);
          if (!checklistId) {
            const name = `Perf ${profileName}`;
            const sample = await timed({
              method: 'POST',
              url: '/checklists',
              endpoint: '/checklists',
              params: { name, idCard: cardId },
            });
            if (sample.status === 200 && sample.data?.id) {
              checklistId = trackCreated(
                'checklists',
                sample.data,
                name,
                cardId
              ).id;
            }
            return sample;
          }
          const operation = OPERATIONS[(sequence - 1) % OPERATIONS.length];
          return timed(operation(checklistId));
        },
      });
      return { run, cleanupRequests: () => cleanupRequests };
    } finally {
      if (checklistId) {
        cleanupRequests += 1;
        await deleteTestChecklist(checklistId);
      }
    }
  }

  describe('[suite:performance] Checklist bounded load profiles', () => {
    it.each(['ramp-up', 'spike', 'stress'])(
      'Should execute bounded %s checklist CRUD requests (CHK-PERF)',
      async (profileName) => {
        requireFixture(`checklists:profile-${profileName}`);
        const profile = boundedProfile(profileName);
        const { run, cleanupRequests } = await runChecklistProfile(profileName);
        const report = buildChecklistReport(run, {
          environment: scope.environment(),
          fixtureRequests: scope.fixture.requests,
          cleanupRequests: cleanupRequests(),
        });
        maybeWriteReport(report, `checklists-api-${profileName}.json`);

        expect(report.retry429Count).toBe(0);
        expect(report.sampleCount).toBe(run.samples.length);
        expect(report.percentileMethod).toBe('nearest-rank');
        expect(report.p99Ms).toBeGreaterThanOrEqual(report.p95Ms);
        expect(report.p95Ms).toBeGreaterThanOrEqual(report.minMs);
        expect(report.cleanupRequests).toBe(1);
        // Every request went through the shared scheduler as 'checklist'.
        run.samples.forEach((sample) => {
          expect(sample.pacingCategory).toBe('checklist');
          if (sample.wireBytes !== null) {
            expect(sample.payloadBytes).toBe(sample.wireBytes);
          }
        });
        const expected = scope.mockMode ? profile.requestsPerStep : LIVE_CAP;
        expect(report.requestedThroughput).toBe(expected);
        expect(report.achievedThroughput).toBe(expected);
        expect(Object.keys(report.perEndpoint)).toEqual(
          expect.arrayContaining(['POST /checklists', 'GET /checklists/{id}'])
        );
      },
      CASE_TIMEOUT_MS
    );

    (scope.mockMode ? it : it.skip)(
      'Should stop load, report backoff and still clean up when the first 429 arrives (CHK-PERF-429)',
      async () => {
        const { stats } = scope.server;
        const hitsBefore = stats.hits;
        const countBefore = scope.server.checklistCount();
        const { run, cleanupRequests } = await runChecklistProfile('spike', {
          onSample: (sequence) => {
            if (sequence === 3) stats.rateLimitNext = 1;
          },
        });
        const report = buildChecklistReport(run);

        expect(run.stoppedOn429).toBe(true);
        expect(run.achievedThroughput).toBe(4);
        expect(report.retry429Count).toBe(1);
        expect(run.rateLimit.backoffMs).toBe(10000);
        // 4 load requests, exactly one of them the 429, then only cleanup.
        expect(stats.hits - hitsBefore).toBe(4 + cleanupRequests());
        expect(stats.log.at(-1)).toMatch(/^DELETE \/checklists\//);
        expect(scope.server.checklistCount()).toBe(countBefore);
      },
      CASE_TIMEOUT_MS
    );

    (scope.mockMode ? it : it.skip)(
      'Should block dependents without sending requests when a critical fixture fails (CHK-SOFT-STOP)',
      async () => {
        const { stats } = scope.server;
        const countBefore = scope.server.checklistCount();
        const owned = await scope.createChecklist('Soft stop owned');
        registerCase('checklists:critical-fixture');
        stats.failNext = {
          method: 'POST',
          pattern: /^\/checklists$/,
          status: 500,
        };
        await expect(
          scope.createChecklist('Critical fixture')
        ).rejects.toThrow();
        failCase('checklists:critical-fixture', 'HTTP 500 on POST /checklists');
        const hitsAfterFailure = stats.hits;

        const dependents = ['add-item', 'read-items'].map((name) => {
          const caseId = `checklists:dependent-${name}`;
          registerCase(caseId, {
            prerequisites: ['checklists:critical-fixture'],
          });
          return resolveCase(caseId);
        });

        dependents.forEach((state) => {
          expect(state.status).toBe('blocked');
          expect(state.status).not.toBe('passed');
          expect(state.diagnostic).toContain('HTTP 500');
        });
        expect(stats.hits).toBe(hitsAfterFailure);
        expect(await scope.cleanupOwnedChecklists()).toBe(1);
        expect(stats.log.at(-1)).toBe(`DELETE /checklists/${owned.id}`);
        expect(scope.server.checklistCount()).toBe(countBefore);
      },
      CASE_TIMEOUT_MS
    );
  });
}

module.exports = { registerChecklistPerformanceTests };
