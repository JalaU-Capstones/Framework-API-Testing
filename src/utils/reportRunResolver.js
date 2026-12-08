const fs = require('node:fs');
const path = require('node:path');
const {
  MANIFEST_FIELDS,
  RESULT_SUFFIX,
  isRunDirectory,
  isLegacyManifest,
  validateRun,
} = require('./reportRunManifest');
const DEFAULT_MAX_RUN_AGE_DAYS = 14;
const DAY_IN_MS = 86_400_000;

function candidateDirectories(resultsDirectory, incomingDirectory) {
  const directories = [];
  const unmanifested = [];
  const legacy = [];
  if (fs.existsSync(resultsDirectory) && isRunDirectory(resultsDirectory)) {
    directories.push({
      directory: resultsDirectory,
      manifestName: 'run-manifest.json',
    });
  }

  if (!fs.existsSync(incomingDirectory)) {
    return { directories, unmanifested, legacy };
  }
  if (!fs.statSync(incomingDirectory).isDirectory()) {
    throw new Error(
      `Integration results path is not a directory: ${incomingDirectory}`
    );
  }

  fs.readdirSync(incomingDirectory, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .sort((left, right) => left.name.localeCompare(right.name))
    .forEach((entry) => {
      const directory = path.join(incomingDirectory, entry.name);
      if (!isRunDirectory(directory)) {
        return;
      }
      const entries = fs.readdirSync(directory);
      const hasResults = entries.some((name) => name.endsWith(RESULT_SUFFIX));
      if (hasResults && !entries.includes('manifest.json')) {
        unmanifested.push(entry.name);
      } else if (hasResults && isLegacyManifest(directory)) {
        legacy.push(entry.name);
      } else {
        directories.push({ directory, manifestName: 'manifest.json' });
      }
    });

  return { directories, unmanifested, legacy };
}

function resolveLatestRun({
  resultsDirectory,
  incomingDirectory,
  now = Date.now(),
  maxAgeDays = DEFAULT_MAX_RUN_AGE_DAYS,
}) {
  const { directories, unmanifested, legacy } = candidateDirectories(
    resultsDirectory,
    incomingDirectory
  );
  const candidates = directories.map(({ directory, manifestName }) =>
    validateRun(directory, manifestName)
  );
  const maxAgeMs = maxAgeDays * DAY_IN_MS;
  const freshCandidates = candidates.filter(
    ({ producedAt }) => now - producedAt <= maxAgeMs
  );

  if (freshCandidates.length === 0) {
    const unmanifestedMessage =
      unmanifested.length + legacy.length > 0
        ? ` Legacy run(s) are not publishable: ${[...unmanifested, ...legacy].join(', ')}.`
        : '';
    const staleMessage =
      candidates.length > 0
        ? ` The newest valid run is older than ${maxAgeDays} days.`
        : '';
    throw new Error(
      `No report runs found within ${maxAgeDays} days.${staleMessage}${unmanifestedMessage} Run "pnpm test:allure" or capture an integration run with "pnpm integration:capture".`
    );
  }

  const latest = freshCandidates.sort(
    (left, right) =>
      right.producedAt - left.producedAt ||
      right.manifest.runId.localeCompare(left.manifest.runId)
  )[0];
  return {
    ...latest,
    ignoredStale: candidates
      .filter((candidate) => now - candidate.producedAt > maxAgeMs)
      .map(({ manifest }) => manifest.runId),
    ignoredUnmanifested: unmanifested,
    ignoredLegacy: legacy,
  };
}

function createReportMetadata(manifest) {
  return {
    ...manifest,
    label: `Framework API testing | ${manifest.runId} | ${manifest.commit}`,
  };
}

module.exports = {
  DEFAULT_MAX_RUN_AGE_DAYS,
  MANIFEST_FIELDS,
  RESULT_SUFFIX,
  createReportMetadata,
  resolveLatestRun,
  validateRun,
};
