const {
  rateLimitReport,
  validateRun,
} = require('../../tests/integration/boards/boardHttpPerformanceLimits');

describe('[type:unit][area:boards][importance:medium][suite:performance] Board HTTP performance policy', () => {
  it('Should honor Retry-After and redact private headers when throttled', () => {
    const report = rateLimitReport(
      {
        data: { error: 'RATE_LIMIT_EXCEEDED' },
        headers: {
          'retry-after': '45',
          'x-rate-limit-api-key': 'private-key',
          authorization: 'Bearer private',
        },
      },
      500
    );
    expect(report).toMatchObject({
      status: 429,
      error: 'RATE_LIMIT_EXCEEDED',
      backoffMs: 45000,
    });
    expect(report.headers['x-rate-limit-api-key']).toBe('[redacted]');
    expect(report.headers.authorization).toBeUndefined();
  });

  it('Should bound requests to the selected profile when validating inputs', () => {
    const endpoints = [{ name: 'board', path: '/boards/1' }];
    expect(validateRun({ profileName: 'stress', endpoints }).maxSamples).toBe(
      114
    );
    expect(() =>
      validateRun({ profileName: 'stress', endpoints, maxSamples: 115 })
    ).toThrow(/maxSamples/);
  });
});
