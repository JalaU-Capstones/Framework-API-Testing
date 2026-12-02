const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '../..');

function listJsFiles(directory) {
  if (!fs.existsSync(directory)) {
    return [];
  }
  return fs.readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const fullPath = path.join(directory, entry.name);
    if (entry.isDirectory()) return listJsFiles(fullPath);
    return entry.name.endsWith('.js') ? [fullPath] : [];
  });
}

const read = (file) => fs.readFileSync(file, 'utf8');
const relative = (file) => path.relative(ROOT, file);

describe('[type:unit][area:lifecycle][importance:high][suite:regression][suite:cleanup] Ownership guard', () => {
  it('Should not use the unguarded board cleanup outside the hooks when code removes boards', () => {
    const files = ['tests/integration', 'scripts', 'src/utils'].flatMap(
      (directory) => listJsFiles(path.join(ROOT, directory))
    );
    const offenders = files
      .filter((file) => /\bcleanupBoards\b/.test(read(file)))
      .map(relative);

    expect(offenders).toEqual([]);
  });

  it('Should keep the workspace helpers read-only when they list boards', () => {
    const files = ['integrationWorkspace.js', 'workspaceVerification.js'].map(
      (name) => path.join(ROOT, 'src', 'utils', name)
    );
    const offenders = files
      .filter((file) =>
        /\.delete\(|cleanup\w*Boards|deleteTestBoard/.test(read(file))
      )
      .map(relative);

    expect(offenders).toEqual([]);
  });
});
