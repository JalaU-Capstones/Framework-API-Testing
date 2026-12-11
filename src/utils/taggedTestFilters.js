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
    'performance',
  ],
};

function parseArguments(argumentsList) {
  const filters = { exclude: {}, include: {}, delay: {} };
  let excluding = false;
  for (let index = 0; index < argumentsList.length; index += 1) {
    const argument = argumentsList[index];
    if (argument === '--') continue;
    const [option, inlineValue] = argument.split(/=(.*)/s, 2);
    if (option === '--delay-ms') {
      const value = inlineValue ?? argumentsList[++index];
      if (!/^\d+$/.test(value || '')) {
        throw new Error('--delay-ms must be a non-negative integer');
      }
      filters.delay.value = Number(value);
      continue;
    }
    const excludeOption = option.startsWith('--exclude-');
    const dimension = option.replace(/^--(?:exclude-)?/, '');
    const target =
      excludeOption || excluding ? filters.exclude : filters.include;
    const allowed = validValues[dimension];
    if (!allowed) throw new Error(`Unknown filter option: ${option}`);
    const value = inlineValue ?? argumentsList[++index];
    if (!value) throw new Error(`Missing value for ${option}`);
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
  if (!filters.include.type) filters.include.type = ['unit'];
  return filters;
}

function buildTestNamePattern(filters) {
  const parts = [];
  for (const [dimension, values] of Object.entries(filters.include)) {
    if (Array.isArray(values) && values.length > 0) {
      parts.push(`(?=.*\\[${dimension}:(?:${values.join('|')})\\])`);
    }
  }
  for (const [dimension, values] of Object.entries(filters.exclude)) {
    values.forEach((value) => parts.push(`(?!.*\\[${dimension}:${value}\\])`));
  }
  return parts.join('');
}

module.exports = { buildTestNamePattern, parseArguments };
