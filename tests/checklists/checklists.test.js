const { buildChecklistPayload } = require('../../src/utils/testDataFactory');

describe('[type:unit][area:checklists][importance:high][suite:regression][suite:crud] Checklists payload fixtures', () => {
  it('CHK-01 builds a checklist payload associated with a Trello card', () => {
    expect(
      buildChecklistPayload({
        name: 'Release checklist',
        idCard: 'card-123',
      })
    ).toEqual({
      name: 'Release checklist',
      idCard: 'card-123',
    });
  });
});
