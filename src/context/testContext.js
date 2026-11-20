const { randomUUID } = require('node:crypto');

// Deletion order: children first, so parents never orphan them.
// Lists are tracked but have no DELETE endpoint; deleting the board removes them.
const RESOURCE_TYPES = Object.freeze([
  'checklists',
  'labels',
  'cards',
  'lists',
  'boards',
]);

function emptyResources() {
  return Object.fromEntries(RESOURCE_TYPES.map((type) => [type, []]));
}

function assertType(type) {
  if (!RESOURCE_TYPES.includes(type)) {
    throw new TypeError(`Unsupported resource type: ${type}`);
  }
}

// Module-scoped state: not reachable from outside this file.
const state = { runId: null, datasetId: null, resources: emptyResources() };
let instance = null;

/**
 * Singleton holding the mutable, test-scoped state: run identity, dataset
 * identity and the IDs of every resource created through the hooks.
 * It stores data only; it never calls the API and never asserts.
 */
class TestContext {
  static getInstance() {
    if (!instance) {
      instance = new TestContext();
    }
    return instance;
  }

  get runId() {
    return state.runId;
  }

  get datasetId() {
    return state.datasetId;
  }

  begin({ datasetId = 'default' } = {}) {
    this.reset();
    state.runId = randomUUID();
    state.datasetId = datasetId;
    return this;
  }

  reset() {
    state.runId = null;
    state.datasetId = null;
    state.resources = emptyResources();
  }

  uniqueName(prefix) {
    const suffix = (state.runId || 'no-run').slice(0, 8);
    return `${prefix} ${suffix}`;
  }

  track(type, id) {
    assertType(type);
    if (typeof id === 'string' && id && !state.resources[type].includes(id)) {
      state.resources[type].push(id);
    }
  }

  untrack(type, id) {
    assertType(type);
    state.resources[type] = state.resources[type].filter((item) => item !== id);
  }

  getResources(type) {
    assertType(type);
    return [...state.resources[type]];
  }

  snapshot() {
    return {
      runId: state.runId,
      datasetId: state.datasetId,
      resources: Object.fromEntries(
        RESOURCE_TYPES.map((type) => [type, [...state.resources[type]]])
      ),
    };
  }
}

module.exports = {
  RESOURCE_TYPES,
  TestContext,
  testContext: TestContext.getInstance(),
};
