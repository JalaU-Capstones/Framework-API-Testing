const { buildCardPayload } = require('../../src/utils/testDataFactory');

describe('Cards payload fixtures', () => {
  it('CARD-01 builds a Trello card payload and copies label IDs', () => {
    const labels = ['label-123'];
    const payload = buildCardPayload({
      name: 'Framework card',
      idList: 'list-123',
      description: 'Created by the card API tests',
      idLabels: labels,
    });

    expect(payload).toEqual({
      name: 'Framework card',
      desc: 'Created by the card API tests',
      idList: 'list-123',
      idLabels: ['label-123'],
    });
    expect(payload.idLabels).not.toBe(labels);
  });

  it('defaults optional descriptions and labels safely', () => {
    expect(
      buildCardPayload({ name: 'Minimal card', idList: 'list-123' })
    ).toEqual({
      name: 'Minimal card',
      desc: '',
      idList: 'list-123',
      idLabels: [],
    });
  });
});
