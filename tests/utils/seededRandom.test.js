const { createSeededRandom } = require('../../src/utils/datasets/seededRandom');

describe('[type:unit][area:datasets][importance:medium][suite:regression] Seeded random generator', () => {
  const draw = (random) => [
    random.next(),
    random.integer(1, 9),
    random.pick(['a', 'b', 'c']),
    random.text(5, 'xyz'),
  ];

  it('Should repeat the same sequence for the same seed', () => {
    expect(draw(createSeededRandom(7))).toEqual(draw(createSeededRandom(7)));
    expect(draw(createSeededRandom(8))).not.toEqual(
      draw(createSeededRandom(7))
    );
  });

  it('Should reject seeds outside the 32-bit range', () => {
    expect(() => createSeededRandom(-1)).toThrow('seed');
    expect(() => createSeededRandom('abc')).toThrow('seed');
  });
});
