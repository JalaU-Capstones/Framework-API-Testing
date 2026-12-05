const { execFileSync } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');
const { randomUUID } = require('node:crypto');
const { RESULT_SUFFIX } = require('../src/utils/reportRunResolver');

// pnpm test:integration:allure writes the Allure results here. This script
// adds the provenance manifest and renames the batch so two captures on the
// same day never overwrite each other.
const incoming = path.resolve(__dirname, '..', 'reports', 'incoming');
const staging = path.join(incoming, 'local');

if (!fs.existsSync(staging)) {
  process.stderr.write(
    `No results in ${staging}; run "pnpm test:integration:allure" first\n`
  );
  process.exitCode = 1;
} else {
  const resultFiles = fs
    .readdirSync(staging)
    .filter((name) => name.endsWith(RESULT_SUFFIX));
  if (resultFiles.length === 0) {
    process.stderr.write(
      `No Allure results in ${staging}; rerun "pnpm test:integration:allure" before capturing the run\n`
    );
    process.exitCode = 1;
  } else {
    resultFiles.forEach((file) => {
      try {
        JSON.parse(fs.readFileSync(path.join(staging, file), 'utf8'));
      } catch {
        throw new Error(
          `Malformed Allure result ${file}; integration run was not captured.`
        );
      }
    });

    const now = new Date();
    const gitValue = (args) =>
      execFileSync('git', args, { encoding: 'utf8' }).trim();
    const manifest = {
      runId: `${now.toISOString()}-${randomUUID()}`,
      commit: process.env.CI_COMMIT_SHA || gitValue(['rev-parse', 'HEAD']),
      branch:
        process.env.CI_COMMIT_REF_NAME ||
        gitValue(['branch', '--show-current']),
      producedAt: now.toISOString(),
      producedBy: process.env.GITLAB_USER_LOGIN || 'local',
      source: 'local-integration',
      suite: 'integration',
    };
    fs.writeFileSync(
      path.join(staging, 'manifest.json'),
      `${JSON.stringify(manifest, null, 2)}\n`
    );

    const stamp = now.toISOString().slice(0, 19).replace(/[:T]/g, '-');
    const batch = path.join(incoming, `${stamp}-integration`);
    fs.renameSync(staging, batch);
    process.stdout.write(
      `Captured integration results in ${path.relative(process.cwd(), batch)}\n`
    );
    process.stdout.write(
      `  commit ${manifest.commit}, by ${manifest.producedBy}\n`
    );
  }
}
