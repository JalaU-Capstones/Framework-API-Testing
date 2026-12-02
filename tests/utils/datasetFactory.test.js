const {
  DEFAULT_SEED,
  GENERATED_RESOURCES,
  LABEL_COLORS,
  buildBoundaryCases,
  buildSeededCases,
  seedFromEnvironment,
} = require('../../src/utils/datasets/datasetFactory');

describe('[type:unit][area:datasets][importance:medium][suite:regression] Dataset factory', () => {
  it('Should generate data for every module', () => {
    expect(GENERATED_RESOURCES).toEqual([
      'boards',
      'cards',
      'labels',
      'checklists',
    ]);
  });

  it('Should cover both sides of the documented card text limit', () => {
    const records = buildBoundaryCases('cards');
    const byId = Object.fromEntries(records.map((r) => [r.caseId, r]));

    expect(byId['CARD-GEN-B02'].payload.name).toHaveLength(16384);
    expect(byId['CARD-GEN-B02'].expectedStatus).toBe(200);
    expect(byId['CARD-GEN-B03'].payload.name).toHaveLength(16385);
    expect(byId['CARD-GEN-B03']).toMatchObject({
      expectedStatus: 400,
      expectedSchema: 'error',
      businessRules: ['errorMentions:name', 'noResourceCreated'],
    });
  });

  it('Should build one label case per documented color', () => {
    expect(
      buildBoundaryCases('labels').map(({ payload }) => payload.color)
    ).toEqual(LABEL_COLORS);
  });

  it('Should keep generated board names detectable by the leak check', () => {
    const boards = [
      ...buildBoundaryCases('boards'),
      ...buildSeededCases('boards'),
    ];
    for (const { payload } of boards) {
      expect(payload.name).toMatch(/^SQE3 DDT-/);
      expect(payload.idOrganization).toBe('{{workspaceId}}');
    }
    expect(boards[0].payload.name).toHaveLength(512);
  });

  it.each(GENERATED_RESOURCES)(
    'Should repeat the same %s records for the same seed',
    (resource) => {
      expect(buildSeededCases(resource, { seed: 42 })).toEqual(
        buildSeededCases(resource, { seed: 42 })
      );
      expect(buildSeededCases(resource, { seed: 43 })).not.toEqual(
        buildSeededCases(resource, { seed: 42 })
      );
    }
  );

  it('Should put the seed in every generated caseId', () => {
    const records = buildSeededCases('checklists', { seed: 5, count: 2 });
    expect(records.map(({ caseId, seed }) => [caseId, seed])).toEqual([
      ['CHK-GEN-S5-01', 5],
      ['CHK-GEN-S5-02', 5],
    ]);
  });

  it('Should validate inputs and read the seed from the environment', () => {
    expect(() => buildBoundaryCases('members')).toThrow('members');
    expect(() => buildSeededCases('cards', { count: 51 })).toThrow('count');
    expect(seedFromEnvironment({})).toEqual({ seed: DEFAULT_SEED, count: 5 });
    expect(
      seedFromEnvironment({ DATASET_SEED: '9', DATASET_RANDOM_COUNT: '2' })
    ).toEqual({ seed: 9, count: 2 });
  });
});
