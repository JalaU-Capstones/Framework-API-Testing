const { spawnSync } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { labelResultsDirectory } = require('../src/utils/allureLabels');
const {
  createReportMetadata,
  resolveLatestRun,
} = require('../src/utils/reportRunResolver');

const projectRoot = path.resolve(__dirname, '..');
const resultsDirectory = path.join(projectRoot, 'allure-results');
const incomingDirectory = path.join(projectRoot, 'reports', 'incoming');
// GitLab Pages serves whatever the pages job publishes as public/.
const outputDirectory = path.join(projectRoot, 'public');

const write = (line) => process.stdout.write(`${line}\n`);
const warn = (line) => process.stderr.write(`${line}\n`);

function reportLabelling({ total, tagged, untagged }) {
  write(`Labelled ${tagged} of ${total} result(s) with their suite tags.`);
  if (untagged.length > 0) {
    warn(
      `${untagged.length} result(s) carry no tags and cannot be filtered by area, type, importance or suite:`
    );
    untagged.forEach((name) => warn(`  ${name}`));
  }
}

function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, (character) => {
    const entities = {
      '&': '&amp;',
      '<': '&lt;',
      '>': '&gt;',
      '"': '&quot;',
      "'": '&#39;',
    };
    return entities[character];
  });
}

function publishRunMetadata(manifest) {
  fs.writeFileSync(
    path.join(outputDirectory, 'run-manifest.json'),
    `${JSON.stringify(manifest, null, 2)}\n`
  );

  const indexPath = path.join(outputDirectory, 'index.html');
  const index = fs.readFileSync(indexPath, 'utf8');
  const details = [
    `Run: ${manifest.runId}`,
    `Produced: ${manifest.producedAt}`,
    `Commit: ${manifest.commit}`,
    `Branch: ${manifest.branch}`,
    `Source: ${manifest.source}`,
  ]
    .map(escapeHtml)
    .join(' | ');
  const banner = `<aside id="run-provenance" style="position:fixed;top:0;left:0;right:0;z-index:10000;padding:8px 12px;background:#172b4d;color:#fff;font:12px sans-serif">${details}</aside>`;
  const updated = index.replace(/<body([^>]*)>/i, `<body$1>${banner}`);
  if (updated === index) {
    throw new Error(
      'Generated Allure report has no <body> element for run provenance.'
    );
  }
  fs.writeFileSync(indexPath, updated);
}

function generateReport(resultsDirectory, manifest) {
  const result = spawnSync(
    'allure',
    [
      'generate',
      resultsDirectory,
      '--clean',
      '--output',
      outputDirectory,
      '--name',
      manifest.label,
    ],
    { cwd: projectRoot, stdio: 'inherit', shell: process.platform === 'win32' }
  );
  if (result.error) {
    throw new Error(`Could not run allure: ${result.error.message}`);
  }
  if (result.status !== 0) {
    throw new Error(`allure generate exited with status ${result.status}`);
  }
  publishRunMetadata(manifest);
}

function main() {
  const run = resolveLatestRun({ resultsDirectory, incomingDirectory });
  if (run.ignoredStale.length > 0) {
    warn(`Ignored stale report run(s): ${run.ignoredStale.join(', ')}`);
  }
  if (run.ignoredUnmanifested.length > 0) {
    warn(
      `Ignored unmanifested legacy run(s): ${run.ignoredUnmanifested.join(', ')}`
    );
  }
  if (run.ignoredLegacy.length > 0) {
    warn(`Ignored legacy manifest run(s): ${run.ignoredLegacy.join(', ')}`);
  }
  const metadata = createReportMetadata(run.manifest);
  const buildInput = fs.mkdtempSync(
    path.join(os.tmpdir(), 'framework-allure-')
  );
  try {
    run.files.forEach((file) =>
      fs.copyFileSync(
        path.join(run.directory, file),
        path.join(buildInput, file)
      )
    );
    reportLabelling(labelResultsDirectory(buildInput));
    generateReport(buildInput, metadata);
  } finally {
    fs.rmSync(buildInput, { recursive: true, force: true });
  }
  write(
    `Published ${metadata.label} from ${metadata.source} (${metadata.producedAt}).`
  );
  write(`Report written to ${outputDirectory}`);
}

try {
  main();
} catch (error) {
  warn(`Report build failed: ${error.message}`);
  process.exitCode = 1;
}
