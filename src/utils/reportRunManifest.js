const fs = require('node:fs');
const path = require('node:path');

const RESULT_SUFFIX = '-result.json';
const MANIFEST_FIELDS = Object.freeze([
  'runId',
  'producedAt',
  'commit',
  'branch',
  'source',
  'suite',
]);

function isRunDirectory(directory) {
  return fs
    .readdirSync(directory, { withFileTypes: true })
    .some(
      (entry) =>
        entry.isFile() &&
        (entry.name === 'manifest.json' ||
          entry.name === 'run-manifest.json' ||
          entry.name.endsWith(RESULT_SUFFIX))
    );
}

function isLegacyManifest(directory) {
  const manifestPath = path.join(directory, 'manifest.json');
  if (!fs.existsSync(manifestPath)) {
    return false;
  }
  try {
    const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
    const legacyFields = [
      'runId',
      'producedAt',
      'commit',
      'producedBy',
      'suite',
    ];
    const hasLegacyFields = legacyFields.every(
      (field) =>
        typeof manifest?.[field] === 'string' && manifest[field].trim() !== ''
    );
    return hasLegacyFields && (!manifest.branch || !manifest.source);
  } catch {
    return false;
  }
}

function validateRun(directory, manifestName) {
  const manifestPath = path.join(directory, manifestName);
  if (!fs.existsSync(manifestPath)) {
    throw new Error(
      `Report run "${path.basename(directory)}" is missing ${manifestName}`
    );
  }

  let manifest;
  try {
    manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
  } catch (error) {
    throw new Error(
      `Report run "${path.basename(directory)}" has malformed ${manifestName}`,
      { cause: error }
    );
  }

  const missing = MANIFEST_FIELDS.filter(
    (field) =>
      typeof manifest?.[field] !== 'string' || manifest[field].trim() === ''
  );
  if (missing.length > 0) {
    throw new Error(
      `Report run "${path.basename(directory)}" manifest is missing: ${missing.join(', ')}`
    );
  }

  const producedAt = Date.parse(manifest.producedAt);
  if (Number.isNaN(producedAt)) {
    throw new Error(
      `Report run "${path.basename(directory)}" has an invalid producedAt timestamp`
    );
  }

  const entries = fs.readdirSync(directory, { withFileTypes: true });
  const resultFiles = entries
    .filter((entry) => entry.isFile() && entry.name.endsWith(RESULT_SUFFIX))
    .map((entry) => entry.name)
    .sort();
  if (resultFiles.length === 0) {
    throw new Error(
      `Report run "${path.basename(directory)}" contains no Allure result files`
    );
  }

  resultFiles.forEach((file) => {
    try {
      const result = JSON.parse(
        fs.readFileSync(path.join(directory, file), 'utf8')
      );
      if (
        result === null ||
        typeof result !== 'object' ||
        Array.isArray(result)
      ) {
        throw new TypeError('Expected an Allure result object');
      }
    } catch (error) {
      throw new Error(
        `Report run "${path.basename(directory)}" contains malformed result ${file}`,
        { cause: error }
      );
    }
  });

  return {
    directory,
    manifest,
    producedAt,
    resultFiles,
    files: entries
      .filter(
        (entry) =>
          entry.isFile() &&
          entry.name !== manifestName &&
          entry.name !== 'manifest.json' &&
          entry.name !== 'run-manifest.json'
      )
      .map((entry) => entry.name),
  };
}

module.exports = {
  MANIFEST_FIELDS,
  RESULT_SUFFIX,
  isRunDirectory,
  isLegacyManifest,
  validateRun,
};
