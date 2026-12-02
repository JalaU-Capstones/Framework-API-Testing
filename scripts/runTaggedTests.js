const { spawnSync } = require('node:child_process');
const path = require('node:path');

const validValues = {
  type: ['unit', 'integration'],
  area: [
    'api',
    'boards',
    'cards',
    'checklists',
    'config',
    'context',
    'datasets',
    'hooks',
    'labels',
    'lifecycle',
    'logging',
    'singleton',
    'utils',
  ],
  importance: ['critical', 'high', 'medium', 'low'],
  suite: [
    'smoke',
    'regression',
    'crud',
    'negative',
    'boundary',
    'e2e',
    'lifecycle',
    'cleanup',
  ],
};

function parseArguments(argumentsList) {
  const filters = { exclude: {}, include: {} };
  let excluding = false;

  for (let index = 0; index < argumentsList.length; index += 1) {
    const argument = argumentsList[index];
    if (argument === '--') {
      continue;
    }

    const [option, inlineValue] = argument.split(/=(.*)/s, 2);
    if (option === '--exclude') {
      excluding = true;
      continue;
    }

    const excludeOption = option.startsWith('--exclude-');
    const dimension = option.replace(/^--(?:exclude-)?/, '');
    const target =
      excludeOption || excluding ? filters.exclude : filters.include;
    const allowed = validValues[dimension];

    if (!allowed) {
      throw new Error(`Unknown filter option: ${option}`);
    }

    const value = inlineValue ?? argumentsList[++index];
    if (!value) {
      throw new Error(`Missing value for ${option}`);
    }

    for (const item of value.split(',')) {
      if (!allowed.includes(item)) {
        throw new Error(
          `Invalid ${dimension} tag "${item}". Choose from: ${allowed.join(', ')}.`
        );
      }

      const values = target[dimension] || [];
      if (!values.includes(item)) {
        if (dimension === 'type' && !excludeOption && values.length > 0) {
          throw new Error('Choose one test type per filtered run.');
        }

        target[dimension] = [...values, item];
      }
    }

    excluding = false;
  }

  if (!filters.include.type) {
    filters.include.type = ['unit'];
  }

  return filters;
}

function buildTestNamePattern(filters) {
  const parts = [];

  for (const [dimension, values] of Object.entries(filters.include)) {
    if (values.length > 0) {
      parts.push(`(?=.*\\[${dimension}:(?:${values.join('|')})\\])`);
    }
  }

  for (const [dimension, values] of Object.entries(filters.exclude)) {
    for (const value of values) {
      parts.push(`(?!.*\\[${dimension}:${value}\\])`);
    }
  }

  return parts.join('');
}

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
  const command = integration ? process.execPath : 'pnpm';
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
  const result = spawnSync(command, runner, { stdio: 'inherit' });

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
