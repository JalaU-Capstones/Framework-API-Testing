const { createSeededRandom, normalizeSeed } = require('./seededRandom');

// generator for every module (specs in factorySpecs.js).
// Seeded valid variations carry the seed in their caseId
// so a failure can be replayed exactly.
const DEFAULT_SEED = 20261122;
const DEFAULT_RANDOM_COUNT = 5;
const GENERATOR_VERSION = 'datasetFactory@1';
const { LABEL_COLORS, SPECS, valid } = require('./factorySpecs');

const GENERATED_RESOURCES = Object.freeze(Object.keys(SPECS));

function specFor(resource) {
  if (!SPECS[resource]) {
    throw new TypeError(`No dataset factory for resource ${resource}`);
  }
  return SPECS[resource];
}

function buildBoundaryCases(resource) {
  return specFor(resource).boundaries();
}

function buildSeededCases(
  resource,
  { seed = DEFAULT_SEED, count = DEFAULT_RANDOM_COUNT } = {}
) {
  const spec = specFor(resource);
  const normalizedSeed = normalizeSeed(seed);
  if (!Number.isInteger(count) || count < 0 || count > 50) {
    throw new TypeError('count must be an integer between 0 and 50');
  }

  const random = createSeededRandom(normalizedSeed);
  return [...Array(count).keys()].map((index) => {
    const number = String(index + 1).padStart(2, '0');
    const caseId = `${spec.prefix}-GEN-S${normalizedSeed}-${number}`;
    const description = `seeded ${resource} ${number} (seed ${normalizedSeed})`;
    const payload = spec.seeded(random, caseId);
    return {
      ...valid(resource, caseId, description, payload),
      seed: normalizedSeed,
    };
  });
}

function seedFromEnvironment(environment = process.env) {
  const seed = environment.DATASET_SEED;
  const count = environment.DATASET_RANDOM_COUNT;
  return {
    seed: seed ? normalizeSeed(seed) : DEFAULT_SEED,
    count: count ? Number(count) : DEFAULT_RANDOM_COUNT,
  };
}

module.exports = {
  DEFAULT_RANDOM_COUNT,
  DEFAULT_SEED,
  GENERATED_RESOURCES,
  GENERATOR_VERSION,
  LABEL_COLORS,
  buildBoundaryCases,
  buildSeededCases,
  seedFromEnvironment,
};
