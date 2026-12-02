const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const {
  applyLabels,
  buildLabels,
  labelResultsDirectory,
  parseTags,
  stripTags,
} = require('../../src/utils/allureLabels');

const SUITE =
  '[type:unit][area:cards][importance:high][suite:regression] Cards payload fixtures';

let directory;

function writeResult(name, labels, extra = {}) {
  const file = path.join(directory, `${name}-result.json`);
  fs.writeFileSync(file, JSON.stringify({ name, labels, ...extra }));
  return file;
}

const valueOf = (labels, name) =>
  labels.filter((label) => label.name === name).map((label) => label.value);

beforeEach(() => {
  directory = fs.mkdtempSync(path.join(os.tmpdir(), 'allure-labels-'));
});

afterEach(() => {
  fs.rmSync(directory, { recursive: true, force: true });
});

describe('[type:unit][area:logging][importance:high][suite:regression] Allure tag parsing', () => {
  test('Should return every tag when the suite title carries the prefix', () => {
    expect(parseTags(SUITE)).toEqual([
      { key: 'type', value: 'unit' },
      { key: 'area', value: 'cards' },
      { key: 'importance', value: 'high' },
      { key: 'suite', value: 'regression' },
    ]);
  });

  test('Should keep every suite tag when a dimension repeats', () => {
    const tags = parseTags('[suite:regression][suite:crud] Boards');

    expect(tags).toHaveLength(2);
    expect(tags.map(({ value }) => value)).toEqual(['regression', 'crud']);
  });

  test('Should accept a hyphenated tag value when the value contains a dash', () => {
    expect(parseTags('[area:test-data] Factories')).toEqual([
      { key: 'area', value: 'test-data' },
    ]);
  });

  test.each([
    { label: 'an untagged title', title: 'Logger utilities' },
    { label: 'an empty title', title: '' },
    { label: 'a missing title', title: undefined },
  ])('Should return no tags when the title is $label', ({ title }) => {
    expect(parseTags(title)).toEqual([]);
  });

  test('Should remove the tag prefix when the readable title is extracted', () => {
    expect(stripTags(SUITE)).toBe('Cards payload fixtures');
  });
});

describe('[type:unit][area:logging][importance:high][suite:regression] Allure label mapping', () => {
  test('Should emit one filterable tag label for every dimension', () => {
    const labels = buildLabels(parseTags(SUITE));

    expect(valueOf(labels, 'tag')).toEqual([
      'type:unit',
      'area:cards',
      'importance:high',
      'suite:regression',
    ]);
  });

  test('Should map the area to a feature and the type to an epic', () => {
    const labels = buildLabels(parseTags(SUITE));

    expect(valueOf(labels, 'feature')).toEqual(['cards']);
    expect(valueOf(labels, 'epic')).toEqual(['unit']);
  });

  test.each([
    ['critical', 'blocker'],
    ['high', 'critical'],
    ['medium', 'normal'],
    ['low', 'minor'],
  ])('Should map importance %s to the %s severity', (importance, severity) => {
    const labels = buildLabels(parseTags(`[importance:${importance}] Suite`));

    expect(valueOf(labels, 'severity')).toEqual([severity]);
  });

  test('Should fall back to the normal severity when the importance is unknown', () => {
    const labels = buildLabels(parseTags('[importance:urgent] Suite'));

    expect(valueOf(labels, 'severity')).toEqual(['normal']);
  });

  test('Should emit no grouping label when the dimension has none', () => {
    const labels = buildLabels(parseTags('[suite:smoke] Suite'));

    expect(labels).toEqual([{ name: 'tag', value: 'suite:smoke' }]);
  });
});

describe('[type:unit][area:logging][importance:high][suite:regression] Allure result labelling', () => {
  test('Should keep the original result unchanged when labels are applied', () => {
    const original = { labels: [{ name: 'parentSuite', value: SUITE }] };

    const { result, tagged } = applyLabels(original);

    expect(tagged).toBe(true);
    expect(original.labels).toHaveLength(1);
    expect(result.labels.length).toBeGreaterThan(1);
  });

  test('Should strip the tag prefix from the suite label when it is readable', () => {
    const { result } = applyLabels({
      labels: [{ name: 'parentSuite', value: SUITE }],
    });

    expect(valueOf(result.labels, 'parentSuite')).toEqual([
      'Cards payload fixtures',
    ]);
  });

  test('Should read suite tags from titlePath when Allure strips the parent suite prefix', () => {
    const { result, tagged } = applyLabels({
      labels: [{ name: 'parentSuite', value: 'Cards payload fixtures' }],
      titlePath: ['framework-api-testing', SUITE],
      fullName: `framework-api-testing:${SUITE} Should build a payload`,
    });

    expect(tagged).toBe(true);
    expect(valueOf(result.labels, 'tag')).toEqual([
      'type:unit',
      'area:cards',
      'importance:high',
      'suite:regression',
    ]);
  });

  test('Should read suite tags from fullName when no titlePath is available', () => {
    const { result, tagged } = applyLabels({
      labels: [{ name: 'parentSuite', value: 'Cards payload fixtures' }],
      fullName: `framework-api-testing:${SUITE} Should build a payload`,
    });

    expect(tagged).toBe(true);
    expect(valueOf(result.labels, 'tag')).toEqual([
      'type:unit',
      'area:cards',
      'importance:high',
      'suite:regression',
    ]);
  });

  test('Should not duplicate mapped labels when a result is labelled repeatedly', () => {
    const original = {
      labels: [{ name: 'parentSuite', value: 'Cards payload fixtures' }],
      titlePath: ['framework-api-testing', SUITE],
    };

    const once = applyLabels(original).result;
    const twice = applyLabels(once).result;

    expect(twice.labels).toEqual(once.labels);
  });

  test('Should report the result as untagged when the suite carries no tags', () => {
    const { tagged } = applyLabels({
      labels: [{ name: 'parentSuite', value: 'Logger utilities' }],
    });

    expect(tagged).toBe(false);
  });

  test('Should report the result as untagged when it holds no labels', () => {
    expect(applyLabels({}).tagged).toBe(false);
  });
});

describe('[type:unit][area:logging][importance:high][suite:regression] Allure results directory', () => {
  test('Should rewrite tagged results and name the untagged ones', () => {
    writeResult('tagged', [{ name: 'parentSuite', value: SUITE }]);
    writeResult('plain', [{ name: 'parentSuite', value: 'Logger utilities' }], {
      fullName: 'tests/utils/logger.test.js#Logger utilities',
    });
    writeResult(
      'title-path',
      [{ name: 'parentSuite', value: 'Cards payload fixtures' }],
      { titlePath: ['framework-api-testing', SUITE] }
    );

    const summary = labelResultsDirectory(directory);

    expect(summary).toMatchObject({ total: 3, tagged: 2 });
    expect(summary.untagged).toEqual([
      'tests/utils/logger.test.js#Logger utilities',
    ]);
  });

  test('Should write the filterable labels to disk when a result is tagged', () => {
    const file = writeResult('tagged', [{ name: 'parentSuite', value: SUITE }]);

    labelResultsDirectory(directory);

    const written = JSON.parse(fs.readFileSync(file, 'utf8'));
    expect(valueOf(written.labels, 'tag')).toContain('area:cards');
    expect(valueOf(written.labels, 'severity')).toEqual(['critical']);
  });

  test('Should ignore container files when the directory holds them', () => {
    writeResult('tagged', [{ name: 'parentSuite', value: SUITE }]);
    fs.writeFileSync(path.join(directory, 'x-container.json'), '{}');

    expect(labelResultsDirectory(directory)).toMatchObject({ total: 1 });
  });

  test('Should fail with a clear message when the directory is missing', () => {
    expect(() => labelResultsDirectory(path.join(directory, 'gone'))).toThrow(
      /No Allure results found.*pnpm test:allure/
    );
  });

  test('Should fail with a clear message when no result files exist', () => {
    fs.writeFileSync(path.join(directory, 'x-container.json'), '{}');

    expect(() => labelResultsDirectory(directory)).toThrow(
      /No Allure result files found/
    );
  });

  test('Should name the file when a result contains invalid JSON', () => {
    fs.writeFileSync(path.join(directory, 'broken-result.json'), '{nope');

    expect(() => labelResultsDirectory(directory)).toThrow(
      /Invalid Allure result in broken-result\.json/
    );
  });
});
