const { buildBoardPayload } = require('../../src/utils/testDataFactory');

describe('Boards payload fixtures', () => {
  it('BRD-01 builds a board payload without default lists', () => {
    expect(
      buildBoardPayload({
        name: 'SQE3 test board',
        description: 'Temporary board for API tests',
      })
    ).toEqual({
      name: 'SQE3 test board',
      desc: 'Temporary board for API tests',
      defaultLists: false,
    });
  });

  it('allows default lists to be requested explicitly', () => {
    expect(
      buildBoardPayload({ name: 'Board with lists', defaultLists: true })
    ).toEqual({
      name: 'Board with lists',
      desc: '',
      defaultLists: true,
    });
  });
});
