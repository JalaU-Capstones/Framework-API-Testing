const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { createFileCoverage } = require('istanbul-lib-coverage');
const { writeCombinedCoverage } = require('../../scripts/combineCoverage');

describe('[type:unit][area:utils][importance:high][suite:regression] Combined coverage report', () => {
  let directory;

  beforeEach(() => {
    directory = fs.mkdtempSync(path.join(os.tmpdir(), 'sqe3-coverage-'));
  });

  afterEach(() => fs.rmSync(directory, { recursive: true, force: true }));

  it('writes distinguishable unit, integration and combined summaries', () => {
    const file = '/project/src/example.js';
    const coverage = createFileCoverage(file);
    coverage.data.statementMap = {
      0: { start: { line: 1, column: 0 }, end: { line: 1, column: 1 } },
    };
    coverage.data.s = { 0: 0 };
    const unit = path.join(directory, 'unit.json');
    const integration = path.join(directory, 'integration.json');
    const output = path.join(directory, 'combined.json');
    fs.writeFileSync(unit, JSON.stringify({ [file]: coverage.toJSON() }));
    coverage.data.s = { 0: 1 };
    fs.writeFileSync(
      integration,
      JSON.stringify({ [file]: coverage.toJSON() })
    );

    const report = writeCombinedCoverage(unit, integration, output);

    expect(report.unit.statements.pct).toBe(0);
    expect(report.integration.statements.pct).toBe(100);
    expect(report.combined.statements.pct).toBe(100);
    expect(JSON.parse(fs.readFileSync(output, 'utf8'))).toEqual(report);
  });

  it('rejects a unit-only report instead of presenting it as combined', () => {
    expect(() =>
      writeCombinedCoverage(
        path.join(directory, 'unit.json'),
        path.join(directory, 'missing-integration.json'),
        path.join(directory, 'combined.json')
      )
    ).toThrow('Both unit and integration coverage files are required');
  });
});
