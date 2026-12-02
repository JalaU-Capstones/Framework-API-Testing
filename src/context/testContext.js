const { createHash, randomUUID } = require('node:crypto');

// Deletion order: children first, so parents never orphan them.
// Lists are tracked but have no DELETE endpoint; deleting the board removes them.
const RESOURCE_TYPES = Object.freeze([
  'checklists',
  'labels',
  'cards',
  'lists',
  'boards',
]);

// Boards are the only workspace-level resource, so a board must prove its
// provenance through the run mark in its name. Other types are checked only
// when a name was recorded for them (their parent board scopes them).
const MARK_REQUIRED_TYPES = Object.freeze(['boards']);
// Types whose hooks add the run mark to the name they send. Checklists and
// labels record their name unmarked, so the mark cannot be demanded of them.
const MARKED_TYPES = Object.freeze(['boards', 'lists', 'cards']);

// One execution ID per run: the runner's ID when present, otherwise one per
// process. The mark is a hash of it, so it is short and still unique.
const EXECUTION_ID = process.env.JEST_LOG_RUN_ID || randomUUID();
const RUN_MARK = `[run:${createHash('sha256')
  .update(EXECUTION_ID)
  .digest('hex')
  .slice(0, 8)}]`;

function emptyResources() {
  return Object.fromEntries(RESOURCE_TYPES.map((type) => [type, []]));
}

function assertType(type) {
  if (!RESOURCE_TYPES.includes(type)) {
    throw new TypeError(`Unsupported resource type: ${type}`);
  }
}

const ownerKey = (type, id) => `${type}:${id}`;

// Module-scoped state: not reachable from outside this file.
const state = {
  runId: null,
  datasetId: null,
  resources: emptyResources(),
  names: new Map(),
  parents: new Map(),
};
let instance = null;

/**
 * Singleton holding the mutable, test-scoped state: case identity, dataset
 * identity, the IDs of every resource created through the hooks and the name
 * each one was created with. It stores data only; it never calls the API.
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

  // Stable for the whole execution, so it is safe to read while Jest collects.
  get runMark() {
    return RUN_MARK;
  }

  begin({ datasetId = 'default' } = {}) {
    this.reset();
    state.runId = randomUUID();
    state.datasetId = datasetId;
    return this;
  }

  setDatasetId(datasetId) {
    if (state.runId === null) {
      throw new Error('Cannot set dataset identity without an active run');
    }
    state.datasetId = datasetId;
    return this;
  }

  reset() {
    state.runId = null;
    state.datasetId = null;
    state.resources = emptyResources();
    state.names = new Map();
    state.parents = new Map();
  }

  uniqueName(prefix) {
    const suffix = (state.runId || 'no-run').slice(0, 8);
    return `${prefix} ${suffix}`;
  }

  ownedName(prefix) {
    return `${prefix} ${RUN_MARK}`;
  }

  markName(name) {
    if (typeof name !== 'string' || !name.trim() || name.includes(RUN_MARK)) {
      return name;
    }
    return `${name} ${RUN_MARK}`;
  }

  track(type, id, { name, parentId } = {}) {
    assertType(type);
    if (typeof id !== 'string' || !id || state.resources[type].includes(id)) {
      return;
    }
    state.resources[type].push(id);
    if (typeof name === 'string') {
      state.names.set(ownerKey(type, id), name);
    }
    if (typeof parentId === 'string' && parentId) {
      state.parents.set(ownerKey(type, id), parentId);
    }
  }

  untrack(type, id) {
    assertType(type);
    state.resources[type] = state.resources[type].filter((item) => item !== id);
    state.names.delete(ownerKey(type, id));
    state.parents.delete(ownerKey(type, id));
  }

  // Ownership = registered in this case AND, for types whose hooks mark the
  // name, carrying this execution's mark.
  isOwned(type, id) {
    assertType(type);
    if (state.runId === null || !state.resources[type].includes(id)) {
      return false;
    }
    const name = state.names.get(ownerKey(type, id));
    if (name === undefined) {
      return !MARK_REQUIRED_TYPES.includes(type);
    }
    return !MARKED_TYPES.includes(type) || name.includes(RUN_MARK);
  }

  getResources(type) {
    assertType(type);
    return [...state.resources[type]];
  }

  getParent(type, id) {
    assertType(type);
    return state.parents.get(ownerKey(type, id));
  }

  untrackChildren(type, parentId) {
    assertType(type);
    state.resources[type]
      .filter((id) => state.parents.get(ownerKey(type, id)) === parentId)
      .forEach((id) => this.untrack(type, id));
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
