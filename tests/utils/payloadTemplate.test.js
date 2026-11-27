const {
  listPlaceholders,
  resolvePayload,
} = require('../../src/utils/datasets/payloadTemplate');

describe('[type:unit][area:datasets][importance:medium][suite:regression] Payload templates', () => {
  it('Should list placeholders in nested values', () => {
    expect(
      listPlaceholders({ idCard: '{{cardId}}', tags: ['{{boardId}}'], n: 1 })
    ).toEqual(['cardId', 'boardId']);
  });

  it('Should resolve placeholders and drop null (not sent) fields', () => {
    expect(
      resolvePayload(
        { name: 'On {{cardId}}', idCard: '{{cardId}}', pos: null, n: 1 },
        { cardId: 'c1' }
      )
    ).toEqual({ name: 'On c1', idCard: 'c1', n: 1 });
    expect(resolvePayload(['{{cardId}}'], { cardId: 'c1' })).toEqual(['c1']);
  });

  it('Should fail when a placeholder has no value', () => {
    expect(() => resolvePayload('{{missing}}', {})).toThrow('{{missing}}');
  });
});
