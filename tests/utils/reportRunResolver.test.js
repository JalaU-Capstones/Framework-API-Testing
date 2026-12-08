const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const {
  createReportMetadata,
  resolveLatestRun,
} = require('../../src/utils/reportRunResolver');

let root;
let resultsDirectory;
let incomingDirectory;

function createRun(parent, directoryName, overrides = {}) {
  const directory = path.join(parent, directoryName);
  fs.mkdirSync(directory, { recursive: true });
  const manifest = {
    runId: directoryName,
    producedAt: '2026-12-01T10:00:00.000Z',
    commit: 'abc123def456',
    branch: 'laboratory6',
    source: 'local-integration',
    suite: 'integration',
    ...overrides,
  };
  fs.writeFileSync(
    path.join(
      directory,
      parent === resultsDirectory ? 'run-manifest.json' : 'manifest.json'
    ),
    JSON.stringify(manifest)
  );
  fs.writeFileSync(
    path.join(directory, 'test-result.json'),
    JSON.stringify({ name: 'labels test', labels: [] })
  );
  return { directory, manifest };
}

beforeEach(() => {
  root = fs.mkdtempSync(path.join(os.tmpdir(), 'report-runs-'));
  resultsDirectory = path.join(root, 'allure-results');
  incomingDirectory = path.join(root, 'incoming');
  fs.mkdirSync(incomingDirectory);
});

afterEach(() => {
  fs.rmSync(root, { recursive: true, force: true });
});

describe('[type:unit][area:logging][importance:high][suite:regression] Latest report run resolution', () => {
  test('Should select the newest valid run from metadata without a code change', () => {
    createRun(resultsDirectory, 'unit-run', {
      runId: 'offline-older',
      producedAt: '2026-12-01T10:00:00.000Z',
      source: 'gitlab-ci',
      suite: 'offline',
    });
    const newest = createRun(incomingDirectory, 'integration-run', {
      runId: 'integration-newest',
      producedAt: '2026-12-02T10:00:00.000Z',
    });

    const selected = resolveLatestRun({ resultsDirectory, incomingDirectory });

    expect(selected.directory).toBe(newest.directory);
    expect(selected.manifest).toEqual(newest.manifest);
  });

  test('Should resolve an offline run when no integration directory exists', () => {
    fs.mkdirSync(resultsDirectory);
    const manifest = {
      runId: 'offline-only',
      producedAt: new Date().toISOString(),
      commit: 'abc123def456',
      branch: 'laboratory6',
      source: 'gitlab-ci',
      suite: 'offline',
    };
    fs.writeFileSync(
      path.join(resultsDirectory, 'run-manifest.json'),
      JSON.stringify(manifest)
    );
    fs.writeFileSync(
      path.join(resultsDirectory, 'offline-result.json'),
      JSON.stringify({ name: 'offline test' })
    );

    const selected = resolveLatestRun({
      resultsDirectory,
      incomingDirectory: path.join(root, 'missing-incoming'),
    });

    expect(selected.manifest).toEqual(manifest);
  });

  test('Should propagate run provenance into the generated report label', () => {
    const run = createRun(incomingDirectory, 'traceable-run', {
      runId: 'run-42',
      producedAt: '2026-12-02T10:00:00.000Z',
      commit: 'fedcba987654',
      branch: 'feature/reporting',
      source: 'local-integration',
    });

    const metadata = createReportMetadata(run.manifest);

    expect(metadata).toEqual({
      ...run.manifest,
      label: 'Framework API testing | run-42 | fedcba987654',
    });
  });

  test('Should reject an empty result run instead of publishing a prior snapshot', () => {
    const directory = path.join(incomingDirectory, 'empty-run');
    fs.mkdirSync(directory);
    fs.writeFileSync(
      path.join(directory, 'manifest.json'),
      JSON.stringify({
        runId: 'empty-run',
        producedAt: '2026-12-02T10:00:00.000Z',
        commit: 'abc123',
        branch: 'laboratory6',
        source: 'local-integration',
        suite: 'integration',
      })
    );

    expect(() =>
      resolveLatestRun({ resultsDirectory, incomingDirectory })
    ).toThrow(/contains no Allure result files/);
  });

  test('Should not publish a stale run as the current report', () => {
    createRun(incomingDirectory, 'stale-run', {
      runId: 'stale-run',
      producedAt: '2026-11-01T10:00:00.000Z',
    });

    expect(() =>
      resolveLatestRun({
        resultsDirectory,
        incomingDirectory,
        now: Date.parse('2026-12-02T10:00:00.000Z'),
      })
    ).toThrow(/newest valid run is older than 14 days/);
  });

  test('Should not publish an unmanifested legacy batch as current', () => {
    const directory = path.join(incomingDirectory, 'legacy-batch');
    fs.mkdirSync(directory);
    fs.writeFileSync(
      path.join(directory, 'test-result.json'),
      JSON.stringify({ name: 'legacy result' })
    );

    expect(() =>
      resolveLatestRun({ resultsDirectory, incomingDirectory })
    ).toThrow(/Legacy run\(s\) are not publishable: legacy-batch/);
  });

  test('Should ignore an old manifest schema when a current run is available', () => {
    const current = createRun(incomingDirectory, 'current-run', {
      runId: 'current-run',
      producedAt: new Date().toISOString(),
      source: 'gitlab-ci',
      suite: 'offline',
    });
    const legacyDirectory = path.join(incomingDirectory, 'legacy-schema');
    fs.mkdirSync(legacyDirectory);
    fs.writeFileSync(
      path.join(legacyDirectory, 'manifest.json'),
      JSON.stringify({
        runId: 'legacy-schema',
        producedAt: '2026-12-01T10:00:00.000Z',
        commit: 'abc123',
        producedBy: 'local',
        suite: 'integration',
      })
    );
    fs.writeFileSync(
      path.join(legacyDirectory, 'legacy-result.json'),
      JSON.stringify({ name: 'legacy result' })
    );

    const selected = resolveLatestRun({ resultsDirectory, incomingDirectory });

    expect(selected.directory).toBe(current.directory);
    expect(selected.ignoredLegacy).toEqual(['legacy-schema']);
  });

  test.each([
    {
      kind: 'manifest',
      manifestContent: '{bad json',
      resultContent: JSON.stringify({ name: 'valid result' }),
      expectedError: /malformed manifest\.json/,
    },
    {
      kind: 'result',
      manifestContent: JSON.stringify({
        runId: 'broken-run',
        producedAt: '2026-12-02T10:00:00.000Z',
        commit: 'abc123',
        branch: 'laboratory6',
        source: 'local-integration',
        suite: 'integration',
      }),
      resultContent: '{invalid',
      expectedError: /malformed result test-result\.json/,
    },
  ])(
    'Should fail clearly for a run with a malformed $kind',
    ({ manifestContent, resultContent, expectedError }) => {
      const directory = path.join(incomingDirectory, 'broken-run');
      fs.mkdirSync(directory);
      fs.writeFileSync(path.join(directory, 'manifest.json'), manifestContent);
      fs.writeFileSync(path.join(directory, 'test-result.json'), resultContent);

      expect(() =>
        resolveLatestRun({ resultsDirectory, incomingDirectory })
      ).toThrow(expectedError);
    }
  );

  test('Should explain how to produce a run when all inputs are missing', () => {
    expect(() =>
      resolveLatestRun({ resultsDirectory, incomingDirectory })
    ).toThrow(/pnpm test:allure.*pnpm integration:capture/);
  });
});
