const fs = require('node:fs');
const path = require('node:path');

// Suite titles carry the repository tag prefix, for example
// "[type:unit][area:api][importance:high][suite:regression] Trello client".
// The same pattern is used by scripts/runTaggedTests.js.
const TAG_PATTERN = /\[(\w+):([\w-]+)\]/g;

const SEVERITY_BY_IMPORTANCE = Object.freeze({
  critical: 'blocker',
  high: 'critical',
  medium: 'normal',
  low: 'minor',
});

// Allure groups tests by these labels, so each tag dimension is mapped to the
// label that makes it browsable as well as filterable.
const GROUPING_LABEL_BY_KEY = Object.freeze({
  area: 'feature',
  type: 'epic',
});

const RESULT_SUFFIX = '-result.json';

function parseTags(title) {
  if (typeof title !== 'string') {
    return [];
  }
  return [...title.matchAll(TAG_PATTERN)].map(([, key, value]) => ({
    key,
    value,
  }));
}

function stripTags(title) {
  return typeof title === 'string'
    ? title.replace(/\[[^\]]*\]/g, '').trim()
    : title;
}

function buildLabels(tags) {
  const labels = [];
  tags.forEach(({ key, value }) => {
    labels.push({ name: 'tag', value: `${key}:${value}` });
    const grouping = GROUPING_LABEL_BY_KEY[key];
    if (grouping) {
      labels.push({ name: grouping, value });
    }
    if (key === 'importance') {
      labels.push({
        name: 'severity',
        value: SEVERITY_BY_IMPORTANCE[value] || 'normal',
      });
    }
  });
  return labels;
}

function readSuiteTags(result) {
  const labels = Array.isArray(result?.labels) ? result.labels : [];
  const parentSuite = labels.find(
    (label) => label.name === 'parentSuite'
  )?.value;
  const titles = [
    parentSuite,
    ...(Array.isArray(result?.titlePath) ? result.titlePath : []),
  ].filter((title) => typeof title === 'string');

  if (!titles.some((title) => parseTags(title).length > 0)) {
    titles.push(result?.fullName, result?.name);
  }

  const seen = new Set();
  return titles.flatMap(parseTags).filter(({ key, value }) => {
    const tag = `${key}:${value}`;
    if (seen.has(tag)) {
      return false;
    }
    seen.add(tag);
    return true;
  });
}

// Returns a new result object; the input is never mutated.
function applyLabels(result) {
  const labels = Array.isArray(result?.labels) ? result.labels : [];
  const tags = readSuiteTags(result);
  if (tags.length === 0) {
    return { result, tagged: false };
  }
  const readable = labels.map((label) =>
    label.name === 'parentSuite'
      ? { ...label, value: stripTags(label.value) }
      : label
  );
  const additions = buildLabels(tags).filter(
    ({ name, value }) =>
      !readable.some((label) => label.name === name && label.value === value)
  );
  return {
    result: { ...result, labels: [...readable, ...additions] },
    tagged: true,
  };
}

function listResultFiles(directory) {
  return fs
    .readdirSync(directory)
    .filter((name) => name.endsWith(RESULT_SUFFIX))
    .map((name) => path.join(directory, name));
}

// Rewrites every Allure result file in place. Files whose suite carries no
// tags are left untouched and counted, so an untagged suite is visible
// instead of silently missing from every filter.
function labelResultsDirectory(directory) {
  if (!fs.existsSync(directory)) {
    throw new Error(
      `No Allure results found in ${directory}; run "pnpm test:allure" first`
    );
  }
  const files = listResultFiles(directory);
  if (files.length === 0) {
    throw new Error(`No Allure result files found in ${directory}`);
  }

  let tagged = 0;
  const untagged = [];
  files.forEach((file) => {
    let parsed;
    try {
      parsed = JSON.parse(fs.readFileSync(file, 'utf8'));
    } catch (error) {
      throw new SyntaxError(`Invalid Allure result in ${path.basename(file)}`, {
        cause: error,
      });
    }
    const { result, tagged: hasTags } = applyLabels(parsed);
    if (hasTags) {
      fs.writeFileSync(file, JSON.stringify(result));
      tagged += 1;
    } else {
      untagged.push(result.fullName || parsed.name || path.basename(file));
    }
  });

  return { total: files.length, tagged, untagged };
}

module.exports = {
  SEVERITY_BY_IMPORTANCE,
  applyLabels,
  buildLabels,
  labelResultsDirectory,
  parseTags,
  stripTags,
};
