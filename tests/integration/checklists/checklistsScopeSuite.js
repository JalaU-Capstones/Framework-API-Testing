const {
  createChecklistsScopeEnvironment,
} = require('./checklistsScopeEnvironment');
const { registerFixtureCase } = require('./checklistsPerformanceSupport');
const {
  registerChecklistItemTests,
} = require('./checklists.items.integration');
const {
  registerChecklistPerformanceTests,
} = require('./checklists.performance.integration');
const {
  registerChecklistPayloadTests,
} = require('./checklists.payload.integration');

// Checklist scope, performance and payload suites. They share one fixture (offline mock or one owned
// live board/list/card) so live setup is spent once for all of them.
function describeChecklistsScope() {
  describe('[type:integration][area:checklists][importance:high] Checklists scope, performance and payload', () => {
    const scope = createChecklistsScopeEnvironment();

    beforeAll(async () => {
      await scope.setup();
      registerFixtureCase(scope);
    });
    afterAll(async () => {
      const cleanup = await scope.teardown();
      process.stdout.write(
        `[checklists cleanup] ${JSON.stringify({ mode: scope.environment().mode, ...cleanup })}\n`
      );
    });

    registerChecklistItemTests(scope);
    registerChecklistPerformanceTests(scope);
    registerChecklistPayloadTests(scope);
  });
}

module.exports = { describeChecklistsScope };
