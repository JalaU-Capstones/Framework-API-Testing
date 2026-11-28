const {
  buildBoardPayload,
  buildCardPayload,
  buildChecklistPayload,
  buildLabelPayload,
} = require('../../src/utils/testDataFactory');

describe('[type:unit][area:utils][importance:medium][suite:regression] Test data factory limits', () => {
  it('Should keep a 16385-character name untouched when a card payload is built', () => {
    const name = 'x'.repeat(16385);

    expect(buildCardPayload({ name, idList: 'list-1' }).name).toHaveLength(
      16385
    );
  });

  it('Should keep Unicode and special characters when payloads are built', () => {
    const name = 'Ñandú 🚀 & <b>"quotes"</b>';

    expect(buildBoardPayload({ name }).name).toBe(name);
    expect(buildChecklistPayload({ name, idCard: 'c1' }).name).toBe(name);
    expect(buildLabelPayload({ name, idBoard: 'b1' }).name).toBe(name);
  });

  it('Should pass empty, null and undefined values through when they are provided', () => {
    expect(buildCardPayload({ name: '', idList: undefined })).toEqual({
      name: '',
      desc: '',
      idList: undefined,
      idLabels: [],
    });
    expect(buildBoardPayload({ name: null }).name).toBeNull();
  });

  it('Should return a new label array when the input array changes afterwards', () => {
    const labels = ['a'];
    const payload = buildCardPayload({
      name: 'n',
      idList: 'l',
      idLabels: labels,
    });

    labels.push('b');

    expect(payload.idLabels).toEqual(['a']);
  });

  it('Should throw when a builder is called without arguments', () => {
    expect(() => buildCardPayload()).toThrow(TypeError);
    expect(() => buildBoardPayload()).toThrow(TypeError);
  });
});
