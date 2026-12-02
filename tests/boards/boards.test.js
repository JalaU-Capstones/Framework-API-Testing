const { buildBoardPayload } = require('../../src/utils/testDataFactory');

describe('[type:unit][area:boards][importance:high][suite:regression][suite:crud] Boards payload fixtures', () => {
  it('Should build a board payload without lists when defaults are used', () => {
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

  it('Should include default lists when they are explicitly requested', () => {
    expect(
      buildBoardPayload({ name: 'Board with lists', defaultLists: true })
    ).toEqual({
      name: 'Board with lists',
      desc: '',
      defaultLists: true,
    });
  });
});
