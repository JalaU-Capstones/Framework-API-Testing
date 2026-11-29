const { createFileCoverage } = require('istanbul-lib-coverage');
const { combineCoverage } = require('../../src/utils/coverageCombiner');

function fileCoverage(file, hits) {
  const coverage = createFileCoverage(file);
  coverage.data.statementMap = {
    0: { start: { line: 1, column: 0 }, end: { line: 1, column: 1 } },
  };
  coverage.data.s = { 0: hits };
  return coverage.toJSON();
}

describe('[type:unit][area:utils][importance:high][suite:regression] Coverage combiner', () => {
  it('merges the same source file without double-counting statements', () => {
    const file = '/project/src/example.js';
    const combined = combineCoverage(
      { [file]: fileCoverage(file, 1) },
      { [file]: fileCoverage(file, 2) }
    );

    expect(combined.fileCoverageFor(file).s).toEqual({ 0: 3 });
    expect(combined.getCoverageSummary().statements.total).toBe(1);
    expect(combined.getCoverageSummary().statements.covered).toBe(1);
  });

  it('includes source files seen only by integration tests', () => {
    const unitFile = '/project/src/unit.js';
    const liveFile = '/project/src/live.js';
    const combined = combineCoverage(
      { [unitFile]: fileCoverage(unitFile, 1) },
      { [liveFile]: fileCoverage(liveFile, 0) }
    );

    expect(combined.files()).toEqual([unitFile, liveFile]);
    expect(combined.getCoverageSummary().statements).toMatchObject({
      total: 2,
      covered: 1,
      pct: 50,
    });
  });
});
