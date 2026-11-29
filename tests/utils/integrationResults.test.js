const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const {
  DEFAULT_MAX_AGE_DAYS,
  assessFreshness,
  ingestIncoming,
  validateBatch,
} = require('../../src/utils/integrationResults');

const NOW = Date.parse('2026-11-29T12:00:00.000Z');
const DAY = 86_400_000;

let root;
let incomingDirectory;
let resultsDirectory;

const manifestFor = (overrides = {}) => ({
  runId: 'mx21pnp5-c366f2ac',
  commit: '1f7f426f',
  producedAt: new Date(NOW - DAY).toISOString(),
  producedBy: 'lfigueredo',
  suite: 'integration',
  ...overrides,
});

function writeBatch(name, { manifest = manifestFor(), files = ['a'] } = {}) {
  const directory = path.join(incomingDirectory, name);
  fs.mkdirSync(directory, { recursive: true });
  if (manifest !== null) {
    fs.writeFileSync(
      path.join(directory, 'manifest.json'),
      typeof manifest === 'string' ? manifest : JSON.stringify(manifest)
    );
  }
  files.forEach((file) =>
    fs.writeFileSync(
      path.join(directory, `${file}-result.json`),
      JSON.stringify({ name: file, labels: [] })
    )
  );
  return directory;
}

const ingest = (options = {}) =>
  ingestIncoming({ incomingDirectory, resultsDirectory, now: NOW, ...options });

beforeEach(() => {
  root = fs.mkdtempSync(path.join(os.tmpdir(), 'integration-results-'));
  incomingDirectory = path.join(root, 'incoming');
  resultsDirectory = path.join(root, 'allure-results');
  fs.mkdirSync(incomingDirectory);
});

afterEach(() => {
  fs.rmSync(root, { recursive: true, force: true });
});

describe('[type:unit][area:logging][importance:high][suite:regression] Integration batch freshness', () => {
  test('Should report the age in days when the batch is recent', () => {
    const freshness = assessFreshness(manifestFor(), { now: NOW });

    expect(freshness).toMatchObject({ ageDays: 1, stale: false, reason: null });
  });

  test('Should mark the batch stale when it is older than the limit', () => {
    const manifest = manifestFor({
      producedAt: new Date(NOW - 20 * DAY).toISOString(),
    });

    expect(assessFreshness(manifest, { now: NOW })).toMatchObject({
      stale: true,
      reason: `older than ${DEFAULT_MAX_AGE_DAYS} days`,
    });
  });

  test('Should honour a custom age limit when one is given', () => {
    const manifest = manifestFor({
      producedAt: new Date(NOW - 3 * DAY).toISOString(),
    });

    expect(assessFreshness(manifest, { now: NOW, maxAgeDays: 2 }).stale).toBe(
      true
    );
  });

  test('Should treat an unreadable timestamp as stale', () => {
    const manifest = manifestFor({ producedAt: 'yesterday' });

    expect(assessFreshness(manifest, { now: NOW })).toMatchObject({
      ageDays: null,
      stale: true,
      reason: 'unreadable producedAt',
    });
  });
});

describe('[type:unit][area:logging][importance:high][suite:regression] Integration batch validation', () => {
  test('Should accept a batch when the manifest and results are complete', () => {
    const directory = writeBatch('run-01');

    expect(validateBatch(directory, { now: NOW }).problems).toEqual([]);
  });

  test('Should reject the batch when the manifest is absent', () => {
    const directory = writeBatch('run-01', { manifest: null });

    expect(validateBatch(directory, { now: NOW }).problems).toEqual([
      'missing manifest.json',
    ]);
  });

  test('Should reject the batch when the manifest is not valid JSON', () => {
    const directory = writeBatch('run-01', { manifest: '{nope' });

    expect(validateBatch(directory, { now: NOW }).problems).toEqual([
      'invalid manifest.json',
    ]);
  });

  test('Should name every missing field when the manifest is incomplete', () => {
    const manifest = manifestFor();
    delete manifest.commit;
    delete manifest.producedBy;
    const directory = writeBatch('run-01', { manifest });

    expect(validateBatch(directory, { now: NOW }).problems).toEqual([
      'manifest is missing: commit, producedBy',
    ]);
  });

  test('Should reject the batch when it carries no result files', () => {
    const directory = writeBatch('run-01', { files: [] });

    expect(validateBatch(directory, { now: NOW }).problems).toEqual([
      'no Allure result files',
    ]);
  });
});

describe('[type:unit][area:logging][importance:high][suite:regression] Integration results ingestion', () => {
  test('Should copy the results and report their provenance when a batch is valid', () => {
    writeBatch('run-01', { files: ['card', 'board'] });

    const summary = ingest();

    expect(summary.copied).toBe(2);
    expect(summary.accepted).toEqual([
      {
        name: 'run-01',
        commit: '1f7f426f',
        producedBy: 'lfigueredo',
        ageDays: 1,
        files: 2,
      },
    ]);
  });

  test('Should prefix copied files with the batch so two batches cannot collide', () => {
    writeBatch('run-01', { files: ['card'] });
    writeBatch('run-02', { files: ['card'] });

    ingest();

    expect(fs.readdirSync(resultsDirectory).sort()).toEqual([
      'run-01-card-result.json',
      'run-02-card-result.json',
    ]);
  });

  test('Should keep ingesting the valid batches when one of them is rejected', () => {
    writeBatch('good', { files: ['card'] });
    writeBatch('broken', { manifest: null, files: ['card'] });

    const summary = ingest();

    expect(summary.accepted.map(({ name }) => name)).toEqual(['good']);
    expect(summary.rejected).toEqual([
      { name: 'broken', problems: ['missing manifest.json'] },
    ]);
    expect(summary.copied).toBe(1);
  });

  test('Should copy nothing from a rejected batch', () => {
    writeBatch('broken', { manifest: null, files: ['card'] });

    ingest();

    expect(fs.readdirSync(resultsDirectory)).toEqual([]);
  });

  test('Should return an empty summary when there is nothing to ingest', () => {
    expect(ingest({ incomingDirectory: path.join(root, 'none') })).toEqual({
      accepted: [],
      rejected: [],
      copied: 0,
    });
  });

  test('Should ignore loose files when only directories are batches', () => {
    writeBatch('run-01', { files: ['card'] });
    fs.writeFileSync(path.join(incomingDirectory, 'README.md'), '# notes');

    expect(ingest().accepted).toHaveLength(1);
  });
});
