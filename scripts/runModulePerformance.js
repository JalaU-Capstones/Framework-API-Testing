const { spawnSync } = require('node:child_process');
const path = require('node:path');

const MODULES = ['labels', 'cards', 'boards', 'checklists'];

function parseArguments(argumentsList) {
  let moduleName = process.env.MODULE || 'labels';
  let profile = process.env.PROFILE || 'ramp-up';
  let delay;
  for (let index = 0; index < argumentsList.length; index += 1) {
    if (argumentsList[index] === '--module') {
      moduleName = argumentsList[index + 1];
      index += 1;
    } else if (argumentsList[index] === '--profile') {
      profile = argumentsList[index + 1];
      index += 1;
    } else if (argumentsList[index] === '--delay-ms') {
      delay = argumentsList[index + 1];
      index += 1;
    }
  }
  if (!MODULES.includes(moduleName)) {
    throw new TypeError(`Unsupported module: ${moduleName}`);
  }
  if (!['ramp-up', 'spike', 'stress'].includes(profile)) {
    throw new TypeError(`Unsupported profile: ${profile}`);
  }
  if (delay !== undefined && !/^\d+$/.test(delay)) {
    throw new TypeError('--delay-ms must be a non-negative integer');
  }
  return { moduleName, profile, delay };
}

function runModulePerformance(argumentsList = process.argv.slice(2)) {
  let options;
  try {
    options = parseArguments(argumentsList);
  } catch (error) {
    process.stderr.write(`${error.message}\n`);
    return 2;
  }
  const env = {
    ...process.env,
    PERFORMANCE_MODULE: options.moduleName,
    PERFORMANCE_PROFILE: options.profile,
  };
  if (options.delay !== undefined) env.TEST_STEP_DELAY_MS = options.delay;
  if (options.moduleName === 'boards') {
    env.PERFORMANCE_API_MODE = 'mock';
    env.MOCK_URL = 'http://127.0.0.1:1';
    const result = spawnSync(
      process.execPath,
      [
        path.join(__dirname, 'runIntegration.js'),
        '--testNamePattern',
        '(?=.*\\[area:boards\\])(?=.*\\[suite:performance\\])',
      ],
      { cwd: path.resolve(__dirname, '..'), env, stdio: 'inherit' }
    );
    return result.error ? 1 : (result.status ?? 1);
  }
  const args =
    options.moduleName === 'labels'
      ? [
          'exec',
          'jest',
          '--runInBand',
          '--coverage=false',
          'tests/unit/labelsPerformance.test.js',
        ]
      : [
          'exec',
          'jest',
          '--runInBand',
          '--coverage=false',
          '--testNamePattern',
          `(?=.*\\[area:${options.moduleName}\\])(?=.*\\[suite:performance\\])`,
        ];
  const result = spawnSync('pnpm', args, {
    cwd: path.resolve(__dirname, '..'),
    env,
    stdio: 'inherit',
  });
  return result.error ? 1 : (result.status ?? 1);
}

if (require.main === module) process.exitCode = runModulePerformance();

module.exports = { MODULES, parseArguments, runModulePerformance };
