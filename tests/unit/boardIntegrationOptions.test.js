const { getTestArguments } = require('../../scripts/boardIntegrationOptions');

test('validates standalone delay and preserves test filters', () => {
  expect(getTestArguments(['--delay-ms', '1500'])).toEqual([
    '--delay-ms',
    '1500',
  ]);
  expect(
    getTestArguments(['--testNamePattern=boards', '--delay-ms', '0'])
  ).toHaveLength(3);
  for (const value of ['bad', '-1', '1.5', '60001']) {
    expect(getTestArguments(['--delay-ms', value])).toBeNull();
  }
  expect(
    getTestArguments(['--testNamePattern=boards', '--unknown'])
  ).toBeNull();
});
