const fs = require('node:fs');
const path = require('node:path');
const { createCoverageMap } = require('istanbul-lib-coverage');
const { combineCoverage } = require('../src/utils/coverageCombiner');

function writeCombinedCoverage(unitFile, integrationFile, outputFile) {
  if (!fs.existsSync(unitFile) || !fs.existsSync(integrationFile)) {
    throw new Error('Both unit and integration coverage files are required');
  }
  const unit = createCoverageMap(JSON.parse(fs.readFileSync(unitFile, 'utf8')));
  const integration = createCoverageMap(
    JSON.parse(fs.readFileSync(integrationFile, 'utf8'))
  );
  const unitSummary = unit.getCoverageSummary().toJSON();
  const integrationSummary = integration.getCoverageSummary().toJSON();
  const combined = combineCoverage(unit.toJSON(), integration.toJSON());
  const report = {
    unit: unitSummary,
    integration: integrationSummary,
    combined: combined.getCoverageSummary().toJSON(),
  };
  fs.mkdirSync(path.dirname(outputFile), { recursive: true });
  fs.writeFileSync(outputFile, `${JSON.stringify(report, null, 2)}\n`);
  return report;
}

if (require.main === module) {
  const root = path.resolve(__dirname, '..', 'coverage');
  const report = writeCombinedCoverage(
    path.join(root, 'coverage-final.json'),
    path.join(root, 'integration', 'coverage-final.json'),
    path.join(root, 'combined', 'coverage-summary.json')
  );
  process.stdout.write(
    `Unit ${report.unit.lines.pct}% | Integration ${report.integration.lines.pct}% | Combined ${report.combined.lines.pct}% lines\n`
  );
}

module.exports = { writeCombinedCoverage };
