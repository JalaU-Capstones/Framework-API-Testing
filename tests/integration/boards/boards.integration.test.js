jest.setTimeout(30000);

const liveBoardSuite =
  process.env.PERFORMANCE_API_MODE !== 'mock' && !process.env.MOCK_URL?.trim();

if (liveBoardSuite) {
  require('./boardCrud.integration');
  require('../datasetSuite').describeDatasets(['boards']);
  require('./boardAuditMembers');
  require('./boardAuditPreferences');
  require('./boardAuditBoundaries');
}

require('./boardHttpPerformanceSuite').describeBoardHttpPerformance();
