const fs = require('node:fs');
const path = require('node:path');

// Integration suites never run in CI, so their results are produced on a
// contributor machine and committed under reports/incoming/<batch>/. Each
// batch carries a manifest that states where the results came from.
const MANIFEST_NAME = 'manifest.json';
const RESULT_SUFFIX = '-result.json';
const REQUIRED_FIELDS = Object.freeze([
  'runId',
  'commit',
  'producedAt',
  'producedBy',
  'suite',
]);
const DEFAULT_MAX_AGE_DAYS = 14;
const DAY_IN_MS = 86_400_000;

function readManifest(batchDirectory) {
  const file = path.join(batchDirectory, MANIFEST_NAME);
  if (!fs.existsSync(file)) {
    return { manifest: null, problems: [`missing ${MANIFEST_NAME}`] };
  }
  try {
    return {
      manifest: JSON.parse(fs.readFileSync(file, 'utf8')),
      problems: [],
    };
  } catch (error) {
    return { manifest: null, problems: [`invalid ${MANIFEST_NAME}`], error };
  }
}

function listResultFiles(batchDirectory) {
  return fs
    .readdirSync(batchDirectory)
    .filter((name) => name.endsWith(RESULT_SUFFIX));
}

function assessFreshness(manifest, { now = Date.now(), maxAgeDays } = {}) {
  const limit = maxAgeDays ?? DEFAULT_MAX_AGE_DAYS;
  const producedAt = Date.parse(manifest?.producedAt);
  if (Number.isNaN(producedAt)) {
    return { ageDays: null, stale: true, reason: 'unreadable producedAt' };
  }
  const ageDays = Math.max(0, (now - producedAt) / DAY_IN_MS);
  return {
    ageDays: Number(ageDays.toFixed(2)),
    stale: ageDays > limit,
    reason: ageDays > limit ? `older than ${limit} days` : null,
  };
}

function validateBatch(batchDirectory, options = {}) {
  const name = path.basename(batchDirectory);
  const { manifest, problems } = readManifest(batchDirectory);
  if (!manifest) {
    return { name, manifest: null, files: [], problems, freshness: null };
  }

  const missing = REQUIRED_FIELDS.filter((field) => !manifest[field]);
  const found = [...problems];
  if (missing.length > 0) {
    found.push(`manifest is missing: ${missing.join(', ')}`);
  }

  const files = listResultFiles(batchDirectory);
  if (files.length === 0) {
    found.push('no Allure result files');
  }

  const freshness = assessFreshness(manifest, options);
  if (freshness.stale) {
    found.push(`stale batch: ${freshness.reason}`);
  }

  return { name, manifest, files, problems: found, freshness };
}

function listBatchDirectories(incomingDirectory) {
  return fs
    .readdirSync(incomingDirectory, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => path.join(incomingDirectory, entry.name))
    .sort();
}

// Copies the batch's result files, prefixing each name with the batch so two
// batches can never overwrite each other inside the shared results directory.
function copyBatch(batch, batchDirectory, resultsDirectory) {
  batch.files.forEach((file) => {
    fs.copyFileSync(
      path.join(batchDirectory, file),
      path.join(resultsDirectory, `${batch.name}-${file}`)
    );
  });
}

// A rejected batch never stops the build: it is reported so the run keeps a
// record of integration evidence that could not be trusted.
function ingestIncoming({
  incomingDirectory,
  resultsDirectory,
  maxAgeDays,
  now,
} = {}) {
  if (!fs.existsSync(incomingDirectory)) {
    return { accepted: [], rejected: [], copied: 0 };
  }
  fs.mkdirSync(resultsDirectory, { recursive: true });

  const accepted = [];
  const rejected = [];
  let copied = 0;

  listBatchDirectories(incomingDirectory).forEach((batchDirectory) => {
    const batch = validateBatch(batchDirectory, { maxAgeDays, now });
    if (batch.problems.length > 0) {
      rejected.push({ name: batch.name, problems: batch.problems });
      return;
    }
    copyBatch(batch, batchDirectory, resultsDirectory);
    copied += batch.files.length;
    accepted.push({
      name: batch.name,
      commit: batch.manifest.commit,
      producedBy: batch.manifest.producedBy,
      ageDays: batch.freshness.ageDays,
      files: batch.files.length,
    });
  });

  return { accepted, rejected, copied };
}

module.exports = {
  DEFAULT_MAX_AGE_DAYS,
  MANIFEST_NAME,
  REQUIRED_FIELDS,
  assessFreshness,
  ingestIncoming,
  validateBatch,
};
