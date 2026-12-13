const { resetDependencyStates } = require('../../src/utils/dependencySoftStop');
const { testContext } = require('../../src/context/testContext');
const auditContext = require('../integration/boards/boardAuditContext');

test('blocks dependent work and cleans only new boards after setup failure', async () => {
  resetDependencyStates();
  testContext.track('boards', 'existing-board');
  const audit = auditContext.createBoardAuditContext('unit-case');
  await audit.setup(async () => {
    testContext.track('boards', 'partial-board');
    throw new Error('setup failed');
  }, 'Temporary board');
  expect(() => audit.requireBoard('Preference update')).toThrow('blocked');
  const cleanup = jest.fn();
  await audit.cleanup(cleanup);
  expect(cleanup).toHaveBeenCalledWith(['partial-board']);
});
