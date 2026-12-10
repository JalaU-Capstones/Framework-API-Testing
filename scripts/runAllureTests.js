const { spawnSync } = require('node:child_process');
const { randomUUID } = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const { RESULT_SUFFIX } = require('../src/utils/reportRunResolver');
const { attachAllureLogs } = require('./attachAllureLogs');

const projectRoot = path.resolve(__dirname, '..');
const resultsDirectory = path.join(projectRoot, 'allure-results');
const jestCli = require.resolve('jest/bin/jest');

function gitValue(args) {
  return execFileSync('git', args, {
    cwd: projectRoot,
    encoding: 'utf8',
  }).trim();
}

function writeRunManifest() {
  const resultFiles = fs
    .readdirSync(resultsDirectory)
    .filter((name) => name.endsWith(RESULT_SUFFIX));
  if (resultFiles.length === 0) {
    throw new Error(
      'No Allure results were produced; check the test output before building a report.'
    );
  }

  const producedAt = new Date();
  const manifest = {
    runId: `${producedAt.toISOString()}-${randomUUID()}`,
    producedAt: producedAt.toISOString(),
    commit: process.env.CI_COMMIT_SHA || gitValue(['rev-parse', 'HEAD']),
    branch:
      process.env.CI_COMMIT_REF_NAME || gitValue(['branch', '--show-current']),
    source: process.env.CI_PIPELINE_ID ? 'gitlab-ci' : 'local',
    suite: 'offline',
    producedBy: process.env.GITLAB_USER_LOGIN || 'local',
  };
  fs.writeFileSync(
    path.join(resultsDirectory, 'run-manifest.json'),
    `${JSON.stringify(manifest, null, 2)}\n`
  );
  process.stdout.write(`Captured Allure run ${manifest.runId}\n`);
  const attached = attachAllureLogs(resultsDirectory);
  process.stdout.write(
    `Attached sanitized logs to ${attached} Allure result(s).\n`
  );
}

function main() {
  fs.rmSync(resultsDirectory, { recursive: true, force: true });
  fs.mkdirSync(resultsDirectory, { recursive: true });

  const result = spawnSync(
    process.execPath,
    [jestCli, '--runInBand', '-c', 'jest.allure.config.js'],
    { cwd: projectRoot, stdio: 'inherit' }
  );
  if (result.error) {
    throw new Error(`Could not run Jest for Allure: ${result.error.message}`);
  }
  if (result.status !== 0) {
    process.exitCode = result.status || 1;
    return;
  }
  writeRunManifest();
}

try {
  main();
} catch (error) {
  process.stderr.write(`Allure run capture failed: ${error.message}\n`);
  process.exitCode = 1;
}
