const {
  resolveDelay,
  categoryFromUrl,
  BUDGETS,
} = require('../../src/utils/outboundScheduler');
const { boundedProfile } = require('../../src/utils/loadProfiles');
const { summarize } = require('../../src/utils/latencyMetrics');

describe('[type:unit][area:pacing][importance:critical] Shared pacing', () => {
  const original = process.env.TEST_STEP_DELAY_MS;
  afterEach(() => {
    if (original === undefined) delete process.env.TEST_STEP_DELAY_MS;
    else process.env.TEST_STEP_DELAY_MS = original;
  });

  it('uses the live default and rejects live zero delay', () => {
    delete process.env.TEST_STEP_DELAY_MS;
    expect(resolveDelay({ live: true })).toBe(1000);
    process.env.TEST_STEP_DELAY_MS = '0';
    expect(() => resolveDelay({ live: true })).toThrow(/reject 0 ms/);
  });

  it('resolves categories and team budgets', () => {
    expect(categoryFromUrl('/labels/123')).toBe('labels');
    expect(categoryFromUrl('/boards/123/lists')).toBe('board');
    expect(BUDGETS).toEqual({
      checklist: 8,
      card: 10,
      board: 12,
      labels: 8,
      combined: 38,
    });
  });

  it('bounds load profiles and reports nearest-rank percentiles', () => {
    expect(boundedProfile('ramp-up').rampSteps).toEqual([2, 4, 6]);
    expect(boundedProfile('stress').rampSteps).toEqual([10, 20, 38]);
    const metrics = summarize([
      { latencyMs: 10, payloadBytes: 100 },
      { latencyMs: 20, payloadBytes: 200 },
      { latencyMs: 30, payloadBytes: 300 },
    ]);
    expect(metrics.p95Ms).toBe(30);
    expect(metrics.p99Ms).toBe(30);
    expect(metrics.responseBodyBytes).toBe(600);
  });
});
