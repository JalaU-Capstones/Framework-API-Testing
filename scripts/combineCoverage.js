const fs = require('node:fs');
const path = require('node:path');
const { createCoverageMap } = require('istanbul-lib-coverage');
const { combineCoverage } = require('../src/utils/coverageCombiner');

function writeCombinedCoverage(unitFile, integrationFile, outputFile) {
  const unit = createCoverageMap(JSON.parse(fs.readFileSync(unitFile, 'utf8')));
  const integration = createCoverageMap(
    JSON.parse(fs.readFileSync(integrationFile, 'utf8'))
  );
  const combined = combineCoverage(unit.toJSON(), integration.toJSON());
  const report = {
    unit: unit.getCoverageSummary().toJSON(),
    integration: integration.getCoverageSummary().toJSON(),
    combined: combined.getCoverageSummary().toJSON(),
  };
  fs.mkdirSync(path.dirname(outputFile), { recursive: true });
  fs.writeFileSync(outputFile, `${JSON.stringify(report, null, 2)}\n`);
  return report;
}

module.exports = { writeCombinedCoverage };
