const fs = require('node:fs');
const path = require('node:path');
const {
  GENERATED_RESOURCES,
  GENERATOR_VERSION,
  buildBoundaryCases,
  buildSeededCases,
  seedFromEnvironment,
} = require('./datasetFactory');
const { assertUniqueCaseIds, normalizeRecord } = require('./recordNormalizer');

// Dataset JSON files live next to this module: src/utils/datasets/*.json
const DATASET_DIRECTORY = __dirname;

function requireMetadata(metadata, source) {
  for (const field of ['dataset', 'resource', 'provenance']) {
    if (!metadata?.[field]) {
      throw new TypeError(`${source}: metadata field "${field}" is required`);
    }
  }
  return metadata;
}

// Each dataset file carries its metadata and records together:
// { dataset, resource, operation, provenance, records: [...] }
function loadDatasetFile(filePath) {
  if (path.extname(filePath).toLowerCase() !== '.json') {
    throw new TypeError(`Unsupported dataset format: ${filePath}`);
  }

  const content = JSON.parse(fs.readFileSync(filePath, 'utf8'));
  const metadata = requireMetadata(content, filePath);
  if (!Array.isArray(content.records) || content.records.length === 0) {
    throw new TypeError(`${filePath}: dataset has no records`);
  }

  const records = content.records.map((raw) =>
    normalizeRecord(raw, {
      dataset: metadata.dataset,
      resource: metadata.resource,
    })
  );
  return { metadata, records: assertUniqueCaseIds(records) };
}

function loadGeneratedDataset(resource, options = seedFromEnvironment()) {
  const metadata = {
    dataset: `${resource}.create.generated`,
    resource,
    provenance: { generator: GENERATOR_VERSION, ...options },
  };
  const records = [
    ...buildBoundaryCases(resource),
    ...buildSeededCases(resource, options),
  ].map((raw) =>
    normalizeRecord(raw, {
      dataset: metadata.dataset,
      resource,
      origin: 'factory',
    })
  );
  return { metadata, records: assertUniqueCaseIds(records) };
}

// Every *.json in the directory, sorted so the execution order is stable.
function listDatasetFiles(directory = DATASET_DIRECTORY) {
  return fs
    .readdirSync(directory)
    .filter((file) => file.endsWith('.json'))
    .sort()
    .map((file) => path.join(directory, file));
}

// Every dataset the data-driven suites execute, already normalized.
// Pass `resources` to keep only some modules (e.g. ['boards']).
function loadAllDatasets({
  directory = DATASET_DIRECTORY,
  generator = seedFromEnvironment(),
  resources,
} = {}) {
  const datasets = [
    ...listDatasetFiles(directory).map(loadDatasetFile),
    ...GENERATED_RESOURCES.map((resource) =>
      loadGeneratedDataset(resource, generator)
    ),
  ];
  assertUniqueCaseIds(datasets.flatMap(({ records }) => records));
  return resources
    ? datasets.filter(({ metadata }) => resources.includes(metadata.resource))
    : datasets;
}

module.exports = {
  DATASET_DIRECTORY,
  listDatasetFiles,
  loadAllDatasets,
  loadDatasetFile,
  loadGeneratedDataset,
};
