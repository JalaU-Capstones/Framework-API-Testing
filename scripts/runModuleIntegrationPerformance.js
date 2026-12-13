const { spawnSync } = require('node:child_process');
const path = require('node:path');
const { MODULES } = require('./runModulePerformance');

function parseArguments(argumentsList) {
  let moduleName = process.env.MODULE || 'labels';
  let live = process.env.PERFORMANCE_API_MODE === 'live';
  let delay;
  for (let index = 0; index < argumentsList.length; index += 1) {
    if (argumentsList[index] === '--module')
      moduleName = argumentsList[++index];
    if (argumentsList[index] === '--live') live = true;
    if (argumentsList[index] === '--delay-ms') delay = argumentsList[++index];
  }
  if (!MODULES.includes(moduleName)) {
    throw new TypeError(`Unsupported module: ${moduleName}`);
  }
  if (delay !== undefined && !/^\d+$/.test(delay)) {
    throw new TypeError('--delay-ms must be a non-negative integer');
  }
  if (moduleName === 'boards' && live) {
    throw new TypeError('Board performance profiles are mock-only');
  }
  return { moduleName, live, delay };
}

function runModuleIntegrationPerformance(
  argumentsList = process.argv.slice(2)
) {
  let options;
  try {
    options = parseArguments(argumentsList);
  } catch (error) {
    process.stderr.write(`${error.message}\n`);
    return 2;
  }
  const env = {
    ...process.env,
    PERFORMANCE_API_MODE: options.live ? 'live' : 'mock',
    JEST_INTEGRATION_COVERAGE: options.moduleName === 'boards' ? '0' : '1',
  };
  if (!options.live) env.MOCK_URL = env.MOCK_URL || 'http://127.0.0.1:1';
  if (options.delay !== undefined) env.TEST_STEP_DELAY_MS = options.delay;
  const pattern = `(?=.*\\[area:${options.moduleName}\\])(?=.*\\[suite:performance\\])`;
  const result = spawnSync(
    process.execPath,
    [path.join(__dirname, 'runIntegration.js'), '--testNamePattern', pattern],
    { cwd: path.resolve(__dirname, '..'), env, stdio: 'inherit' }
  );
  return result.error ? 1 : (result.status ?? 1);
}

if (require.main === module)
  process.exitCode = runModuleIntegrationPerformance();

module.exports = { parseArguments, runModuleIntegrationPerformance };
