function normalizeSeed(seed) {
  const value = Number(seed);
  if (!Number.isInteger(value) || value < 0 || value > 0xffffffff) {
    throw new TypeError('seed must be an integer between 0 and 4294967295');
  }
  return value;
}

function createSeededRandom(seed) {
  let state = normalizeSeed(seed);

  function next() {
    state = (state + 0x6d2b79f5) >>> 0;
    let value = state;
    value = Math.imul(value ^ (value >>> 15), value | 1);
    value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
  }

  function integer(minimum, maximum) {
    return minimum + Math.floor(next() * (maximum - minimum + 1));
  }

  function pick(values) {
    return values[integer(0, values.length - 1)];
  }

  function text(length, alphabet) {
    const characters = Array.from(alphabet);
    return Array.from({ length }, () => pick(characters)).join('');
  }

  return { next, integer, pick, text };
}

module.exports = { createSeededRandom, normalizeSeed };
