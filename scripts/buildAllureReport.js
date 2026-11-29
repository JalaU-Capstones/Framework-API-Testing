const { spawnSync } = require('node:child_process');
const path = require('node:path');
const { labelResultsDirectory } = require('../src/utils/allureLabels');
const { ingestIncoming } = require('../src/utils/integrationResults');

const projectRoot = path.resolve(__dirname, '..');
const resultsDirectory = path.join(projectRoot, 'allure-results');
const incomingDirectory = path.join(projectRoot, 'reports', 'incoming');
// GitLab Pages serves whatever the pages job publishes as public/.
const outputDirectory = path.join(projectRoot, 'public');

const write = (line) => process.stdout.write(`${line}\n`);
const warn = (line) => process.stderr.write(`${line}\n`);

function reportIngestion({ accepted, rejected, copied }) {
  if (accepted.length === 0 && rejected.length === 0) {
    write('No externally generated integration results to ingest.');
    return;
  }
  write(`Ingested ${copied} integration result(s):`);
  accepted.forEach(({ name, commit, producedBy, ageDays, files }) =>
    write(
      `  ${name}: ${files} file(s), commit ${commit}, by ${producedBy}, ${ageDays} day(s) old`
    )
  );
  // Rejected batches are reported but never fail the build, so a bad batch
  // cannot hide the pipeline results that are already valid.
  rejected.forEach(({ name, problems }) =>
    warn(`  rejected ${name}: ${problems.join('; ')}`)
  );
}

function reportLabelling({ total, tagged, untagged }) {
  write(`Labelled ${tagged} of ${total} result(s) with their suite tags.`);
  if (untagged.length > 0) {
    warn(
      `${untagged.length} result(s) carry no tags and cannot be filtered by area, type, importance or suite:`
    );
    untagged.forEach((name) => warn(`  ${name}`));
  }
}

function generateReport() {
  const result = spawnSync(
    'allure',
    [
      'generate',
      resultsDirectory,
      '--clean',
      '--output',
      outputDirectory,
      '--name',
      'Trello API framework',
    ],
    { cwd: projectRoot, stdio: 'inherit', shell: process.platform === 'win32' }
  );
  if (result.error) {
    throw new Error(`Could not run allure: ${result.error.message}`);
  }
  if (result.status !== 0) {
    throw new Error(`allure generate exited with status ${result.status}`);
  }
}

function main() {
  reportIngestion(ingestIncoming({ incomingDirectory, resultsDirectory }));
  reportLabelling(labelResultsDirectory(resultsDirectory));
  generateReport();
  write(`Report written to ${outputDirectory}`);
}

try {
  main();
} catch (error) {
  warn(`Report build failed: ${error.message}`);
  process.exitCode = 1;
}
