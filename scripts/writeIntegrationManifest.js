const { execSync } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');

// pnpm test:integration:allure writes the Allure results here. This script
// adds the provenance manifest and renames the batch so two captures on the
// same day never overwrite each other.
const incoming = path.resolve(__dirname, '..', 'reports', 'incoming');
const staging = path.join(incoming, 'local');

const fromGit = (command, fallback) => {
  try {
    return execSync(command, { encoding: 'utf8' }).trim() || fallback;
  } catch {
    return fallback;
  }
};

if (!fs.existsSync(staging)) {
  process.stderr.write(
    `No results in ${staging}; run "pnpm test:integration:allure" first\n`
  );
  process.exitCode = 1;
} else {
  const now = new Date();
  const manifest = {
    runId: `${now.getTime().toString(36)}-integration`,
    commit: fromGit('git rev-parse --short HEAD', 'unknown'),
    producedAt: now.toISOString(),
    producedBy: fromGit('git config user.name', 'unknown'),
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
