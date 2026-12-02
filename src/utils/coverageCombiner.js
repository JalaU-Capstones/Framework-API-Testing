const { createCoverageMap } = require('istanbul-lib-coverage');

function combineCoverage(unitCoverage, integrationCoverage) {
  const combined = createCoverageMap(unitCoverage);
  combined.merge(integrationCoverage);
  return combined;
}

module.exports = { combineCoverage };
