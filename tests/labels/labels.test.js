const { buildLabelPayload } = require('../../src/utils/testDataFactory');

describe('Labels payload fixtures', () => {
  it('LBL-01 builds a label payload with Trello default color', () => {
    expect(
      buildLabelPayload({ name: 'Regression', idBoard: 'board-123' })
    ).toEqual({
      name: 'Regression',
      idBoard: 'board-123',
      color: 'green',
    });
  });

  it('preserves an explicitly selected label color', () => {
    expect(
      buildLabelPayload({
        name: 'Critical',
        idBoard: 'board-123',
        color: 'red',
      })
    ).toEqual({
      name: 'Critical',
      idBoard: 'board-123',
      color: 'red',
    });
  });
});
