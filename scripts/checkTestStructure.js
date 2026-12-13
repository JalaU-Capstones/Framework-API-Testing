const fs = require('node:fs');
const path = require('node:path');

const testsDirectory = path.join(__dirname, '..', 'tests');
const sharedDirectories = new Set(['hooks', 'utils', 'integration']);
const errors = [];

function testFilesIn(directory) {
  return fs.readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const entryPath = path.join(directory, entry.name);

    if (entry.isDirectory()) {
      return testFilesIn(entryPath).map((file) => path.join(entry.name, file));
    }

    return entry.isFile() && entry.name.endsWith('.test.js')
      ? [entry.name]
      : [];
  });
}

function checkResourceDirectory(directory, expectedFile) {
  const testFiles = testFilesIn(directory);

  if (testFiles.length !== 1 || testFiles[0] !== expectedFile) {
    errors.push(
      `${path.relative(testsDirectory, directory)} must contain only ${expectedFile}; found ${testFiles.join(', ') || 'no test files'}`
    );
  }
}

for (const entry of fs.readdirSync(testsDirectory, { withFileTypes: true })) {
  if (!entry.isDirectory() || sharedDirectories.has(entry.name)) {
    continue;
  }

  const directory = path.join(testsDirectory, entry.name);

  // Unit tests can be split into multiple files by responsibility.
  if (entry.name === 'unit') {
    const testFiles = testFilesIn(directory);

    if (testFiles.length === 0) {
      errors.push('tests/unit must contain at least one *.test.js file');
    }

    continue;
  }

  checkResourceDirectory(directory, `${entry.name}.test.js`);
}

const integrationDirectory = path.join(testsDirectory, 'integration');

if (fs.existsSync(integrationDirectory)) {
  const misplacedIntegrationTests = testFilesIn(integrationDirectory).filter(
    (file) => path.dirname(file) === '.'
  );

  if (misplacedIntegrationTests.length > 0) {
    errors.push(
      'Live integration test files must be grouped under tests/integration/<resource>/'
    );
  }

  for (const entry of fs.readdirSync(integrationDirectory, {
    withFileTypes: true,
  })) {
    if (entry.isDirectory()) {
      checkResourceDirectory(
        path.join(integrationDirectory, entry.name),
        entry.name === 'boards'
          ? 'boardCrud.integration.test.js'
          : `${entry.name}.integration.test.js`
      );
    }
  }
}

if (errors.length > 0) {
  process.stderr.write(`${errors.join('\n')}\n`);
  process.exitCode = 1;
} else {
  process.stdout.write('Test resource file structure is valid.\n');
}
