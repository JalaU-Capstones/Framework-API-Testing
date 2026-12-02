const {
  RESOURCE_TYPES,
  TestContext,
  testContext,
} = require('../../src/context/testContext');

describe('[type:unit][area:context][importance:high][suite:regression] Test context Singleton', () => {
  it('Should return the same instance when it is requested repeatedly', () => {
    expect(TestContext.getInstance()).toBe(testContext);
    expect(TestContext.getInstance()).toBe(TestContext.getInstance());
  });

  it('Should expose run and dataset identity when a case begins', () => {
    testContext.begin({ datasetId: 'boards-dataset' });

    expect(testContext.runId).toEqual(expect.any(String));
    expect(testContext.datasetId).toBe('boards-dataset');
  });

  it('Should assign a new run ID when another case begins', () => {
    testContext.begin();
    const first = testContext.runId;
    testContext.begin();

    expect(testContext.runId).not.toBe(first);
    expect(testContext.datasetId).toBe('default');
  });

  it('Should build unique names from the run ID', () => {
    testContext.begin();

    expect(testContext.uniqueName('BRD-01')).toBe(
      `BRD-01 ${testContext.runId.slice(0, 8)}`
    );
  });
});

describe('[type:unit][area:context][importance:high][suite:regression] Test context resources', () => {
  it('Should start every case without tracked resources', () => {
    for (const type of RESOURCE_TYPES) {
      expect(testContext.getResources(type)).toEqual([]);
    }
  });

  it('Should track created resource IDs once per type', () => {
    testContext.track('boards', 'board-1');
    testContext.track('boards', 'board-1');
    testContext.track('cards', 'card-1');

    expect(testContext.getResources('boards')).toEqual(['board-1']);
    expect(testContext.getResources('cards')).toEqual(['card-1']);
  });

  it('Should ignore missing or non-string identifiers', () => {
    testContext.track('labels', undefined);
    testContext.track('labels', '');
    testContext.track('labels', 42);

    expect(testContext.getResources('labels')).toEqual([]);
  });

  it('Should stop tracking a resource when it is untracked', () => {
    testContext.track('cards', 'card-1');
    testContext.track('cards', 'card-2');
    testContext.untrack('cards', 'card-1');

    expect(testContext.getResources('cards')).toEqual(['card-2']);
  });

  it('Should reject unsupported resource types', () => {
    expect(() => testContext.track('members', 'member-1')).toThrow(
      'Unsupported resource type: members'
    );
    expect(() => testContext.getResources('members')).toThrow(TypeError);
  });

  it('Should return copies so callers cannot mutate the state', () => {
    testContext.track('boards', 'board-1');
    testContext.getResources('boards').push('intruder');
    testContext.snapshot().resources.boards.push('intruder');

    expect(testContext.getResources('boards')).toEqual(['board-1']);
  });

  it('Should clear identity and resources when it is reset', () => {
    testContext.track('boards', 'board-1');
    testContext.reset();

    expect(testContext.snapshot()).toEqual({
      runId: null,
      datasetId: null,
      resources: {
        checklists: [],
        labels: [],
        cards: [],
        lists: [],
        boards: [],
      },
    });
  });
});

describe('[type:unit][area:context][importance:high][suite:regression][suite:lifecycle] Test context lifecycle reset', () => {
  it('Should leave resources tracked by one case (part 1)', () => {
    testContext.track('boards', 'leaked-board');

    expect(testContext.getResources('boards')).toEqual(['leaked-board']);
  });

  it('Should start the next case clean (part 2)', () => {
    expect(testContext.getResources('boards')).toEqual([]);
    expect(testContext.datasetId).toBe('unit');
  });
});
