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

/**
 * Singleton holding the mutable, test-scoped state: run identity, dataset
 * identity and the IDs of every resource created through the hooks.
 * It stores data only; it never calls the API and never asserts.
 */
class TestContext {
  static #instance;

  #runId = null;
  #datasetId = null;
  #resources = emptyResources();

  static getInstance() {
    if (!TestContext.#instance) {
      TestContext.#instance = new TestContext();
    }
    return TestContext.#instance;
  }

  get runId() {
    return this.#runId;
  }

  get datasetId() {
    return this.#datasetId;
  }

  begin({ datasetId = 'default' } = {}) {
    this.reset();
    this.#runId = randomUUID();
    this.#datasetId = datasetId;
    return this;
  }

  reset() {
    this.#runId = null;
    this.#datasetId = null;
    this.#resources = emptyResources();
  }

  uniqueName(prefix) {
    const suffix = (this.#runId || 'no-run').slice(0, 8);
    return `${prefix} ${suffix}`;
  }

  track(type, id) {
    assertType(type);
    if (typeof id === 'string' && id && !this.#resources[type].includes(id)) {
      this.#resources[type].push(id);
    }
  }

  untrack(type, id) {
    assertType(type);
    this.#resources[type] = this.#resources[type].filter((item) => item !== id);
  }

  getResources(type) {
    assertType(type);
    return [...this.#resources[type]];
  }

  snapshot() {
    return {
      runId: this.#runId,
      datasetId: this.#datasetId,
      resources: Object.fromEntries(
        RESOURCE_TYPES.map((type) => [type, [...this.#resources[type]]])
      ),
    };
  }
}

module.exports = {
  RESOURCE_TYPES,
  TestContext,
  testContext: TestContext.getInstance(),
};
