const { spawnSync } = require('node:child_process');
const path = require('node:path');
const {
  buildTestNamePattern,
  parseArguments,
} = require('../src/utils/taggedTestFilters');

function runTaggedTests(argumentsList = process.argv.slice(2)) {
  let filters;
  try {
    filters = parseArguments(argumentsList);
  } catch (error) {
    process.stderr.write(`${error.message}\n`);
    return 2;
  }
  const pattern = buildTestNamePattern(filters);
  const integration = filters.include.type?.includes('integration');
  const env =
    filters.delay.value === undefined
      ? process.env
      : {
          ...process.env,
          TEST_STEP_DELAY_MS: String(filters.delay.value),
        };
  const runner = integration
    ? [path.join(__dirname, 'runIntegration.js'), '--testNamePattern', pattern]
    : [
        'exec',
        'jest',
        '--runInBand',
        '--coverage=false',
        '--testNamePattern',
        pattern,
      ];
  const result = spawnSync(integration ? process.execPath : 'pnpm', runner, {
    stdio: 'inherit',
    env,
  });
  if (result.error) {
    process.stderr.write(
      `Could not start tagged test run: ${result.error.message}\n`
    );
    return 1;
  }
  return result.status ?? 1;
}

if (require.main === module) {
  process.exitCode = runTaggedTests();
}

module.exports = { buildTestNamePattern, parseArguments };
