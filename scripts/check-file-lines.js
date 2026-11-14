const fs = require('node:fs');
const path = require('node:path');

const projectRoot = path.resolve(__dirname, '..');
const lineLimits = [
  { directory: 'src', maximum: 200 },
  { directory: 'tests', maximum: 250 },
  { directory: 'config', maximum: 150 },
  { directory: 'utils', maximum: 150 },
  { directory: 'scripts', maximum: 150 },
];
const violations = [];
let checkedFiles = 0;

function listFiles(directory) {
  return fs.readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const entryPath = path.join(directory, entry.name);

    if (entry.isDirectory()) {
      return listFiles(entryPath);
    }

    return entry.isFile() ? [entryPath] : [];
  });
}

function countLines(content) {
  if (content.length === 0) {
    return 0;
  }

  const lineCount = content.split(/\r\n|\n|\r/).length;
  return lineCount - (/(?:\r\n|\n|\r)$/.test(content) ? 1 : 0);
}

for (const { directory, maximum } of lineLimits) {
  const absoluteDirectory = path.join(projectRoot, directory);
  if (!fs.existsSync(absoluteDirectory)) {
    continue;
  }

  for (const filePath of listFiles(absoluteDirectory)) {
    checkedFiles += 1;
    const lineCount = countLines(fs.readFileSync(filePath, 'utf8'));

    if (lineCount > maximum) {
      violations.push(
        `${path.relative(projectRoot, filePath)} has ${lineCount} lines; maximum is ${maximum}. Refactor it into cohesive, focused modules.`
      );
    }
  }
}

if (violations.length > 0) {
  process.stderr.write(
    `File line limit violations:\n${violations.map((violation) => `- ${violation}`).join('\n')}\n`
  );
  process.exitCode = 1;
} else {
  process.stdout.write(`File line limits passed for ${checkedFiles} files.\n`);
}
