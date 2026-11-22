const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const {
  listDatasetFiles,
  loadAllDatasets,
  loadDatasetFile,
} = require('../../src/utils/datasets/datasetLoader');
const {
  findProhibitedData,
} = require('../../src/utils/datasets/fixtureSafety');

describe('Dataset loader', () => {
  let directory;
  const write = (name, content) => {
    fs.writeFileSync(path.join(directory, name), content);
    return path.join(directory, name);
  };

  beforeEach(() => {
    directory = fs.mkdtempSync(path.join(os.tmpdir(), 'datasets-'));
  });
  afterEach(() => fs.rmSync(directory, { recursive: true, force: true }));

  it('Should load every module from JSON and the factory', () => {
    const datasets = loadAllDatasets({ generator: { seed: 1, count: 2 } });
    const resources = new Set(
      datasets.map(({ metadata }) => metadata.resource)
    );

    expect([...resources].sort()).toEqual([
      'boards',
      'cards',
      'checkItems',
      'checklists',
      'labels',
    ]);
    expect(datasets.every(({ records }) => records.length > 0)).toBe(true);
    expect(
      datasets.filter(({ metadata }) => metadata.dataset.endsWith('generated'))
    ).toHaveLength(4);
  });

  it('Should filter datasets by module', () => {
    const datasets = loadAllDatasets({ resources: ['labels'] });
    expect(datasets.map(({ metadata }) => metadata.dataset)).toEqual([
      'labels.create.invalid',
      'labels.create.valid',
      'labels.create.generated',
    ]);
  });

  it('Should keep JSON types, including null for parameters not sent', () => {
    const byId = Object.fromEntries(
      loadAllDatasets({ resources: ['checkItems'] })
        .flatMap(({ records }) => records)
        .map((record) => [record.caseId, record.payload])
    );

    expect(byId['ITEM-JSON-02'].checked).toBe(true);
    expect(byId['ITEM-JSON-01'].checked).toBe(false);
    expect(byId['ITEM-JSON-03'].checked).toBeNull();
    expect(byId['ITEM-JSON-08'].name).toBe('');
  });

  it('Should keep committed datasets free of prohibited data', () => {
    for (const file of listDatasetFiles()) {
      const text = fs.readFileSync(file, 'utf8');
      expect([path.basename(file), findProhibitedData(text)]).toEqual([
        path.basename(file),
        [],
      ]);
    }
  });

  it('Should reject unsupported, empty and metadata-less datasets', () => {
    expect(() => loadDatasetFile(write('a.txt', ''))).toThrow('Unsupported');
    expect(() => loadDatasetFile(write('b.json', '{"records":[]}'))).toThrow(
      'metadata field "dataset"'
    );
    const meta = '{"dataset":"d","resource":"checklists","provenance":{}}';
    expect(() => loadDatasetFile(write('c.json', meta))).toThrow('no records');
    expect(() => loadDatasetFile(write('d.csv', 'caseId\n'))).toThrow(
      'Unsupported'
    );
  });
});
