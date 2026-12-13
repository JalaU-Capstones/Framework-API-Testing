const {
  createBoardsPerformanceFixture,
} = require('./boardsPerformanceSupport');

function describeBoardHttpPerformance() {
  jest.setTimeout(45000);
  const describeMockOnly =
    process.env.PERFORMANCE_API_MODE === 'mock' ? describe : describe.skip;
  describeMockOnly(
    '[type:integration][area:boards][importance:medium][suite:performance] Local board HTTP performance',
    () => {
      let fixture;
      beforeAll(async () => {
        fixture = await createBoardsPerformanceFixture();
      });
      afterAll(async () => {
        if (fixture) await fixture.teardown();
      });
    }
  );
}

module.exports = { describeBoardHttpPerformance };
