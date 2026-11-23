const { assertKnownRule } = require('./businessRules');
const { listPlaceholders } = require('./payloadTemplate');
const { resolveSchema } = require('./responseSchemas');

// Runtime variables each resource's preconditions bind, so fixtures can use
// placeholders such as {{listId}} instead of real IDs.
const LIST_VARIABLES = ['workspaceId', 'boardId', 'listId'];
const CARD_VARIABLES = [...LIST_VARIABLES, 'cardId'];
const RESOURCE_PRECONDITIONS = Object.freeze({
  boards: { always: ['workspaceId'], optional: {} },
  cards: { always: LIST_VARIABLES, optional: { label: ['labelId'] } },
  labels: { always: ['workspaceId', 'boardId'], optional: {} },
  checklists: { always: CARD_VARIABLES, optional: {} },
  checkItems: { always: [...CARD_VARIABLES, 'checklistId'], optional: {} },
});

const CASE_ID = /^[A-Z][A-Z0-9]*(?:-[A-Z0-9]+)+$/;

function toStatusList(value) {
  const statuses = Array.isArray(value) ? value : [value];
  const valid =
    statuses.length > 0 &&
    statuses.every((status) => Number.isInteger(status) && status >= 100);
  return valid ? statuses : null;
}

function collectErrors(raw, resource) {
  const errors = [];
  const definition = RESOURCE_PRECONDITIONS[resource];
  const preconditions = raw.preconditions ?? [];

  if (!definition) {
    return [`unsupported resource ${resource}`];
  }
  if (!CASE_ID.test(raw.caseId || '')) {
    errors.push('caseId must look like CHK-JSON-01');
  }
  if (typeof raw.description !== 'string' || raw.description === '') {
    errors.push('description is required');
  }
  if (!raw.payload || typeof raw.payload !== 'object') {
    errors.push('payload must be an object');
  }
  if (!toStatusList(raw.expectedStatus)) {
    errors.push('expectedStatus must be an HTTP status or a list of them');
  }
  for (const field of ['expectedSchema', 'businessRules']) {
    if (raw[field] === undefined) {
      errors.push(`${field} is required (use [] for no rules)`);
    }
  }
  if (!Array.isArray(raw.businessRules ?? [])) {
    errors.push('businessRules must be an array');
  }
  if (!Array.isArray(preconditions)) {
    return [...errors, 'preconditions must be an array'];
  }

  const unknown = preconditions.filter(
    (name) => !Object.hasOwn(definition.optional, name)
  );
  if (unknown.length > 0) {
    errors.push(`unknown preconditions: ${unknown.join(', ')}`);
  }

  const available = new Set([
    ...definition.always,
    ...preconditions.flatMap((name) => definition.optional[name] || []),
  ]);
  const missing = listPlaceholders(raw.payload).filter(
    (name) => !available.has(name)
  );
  if (missing.length > 0) {
    errors.push(`placeholders without a precondition: ${missing.join(', ')}`);
  }

  for (const step of [
    () => resolveSchema(raw.expectedSchema),
    () => (raw.businessRules || []).forEach(assertKnownRule),
  ]) {
    try {
      step();
    } catch (error) {
      errors.push(error.message);
    }
  }

  return errors;
}

// Converts a raw JSON or generated record into the single shape every suite uses.
function normalizeRecord(raw, { dataset, resource, origin = 'fixture' }) {
  const errors = collectErrors(raw || {}, resource);
  if (errors.length > 0) {
    throw new TypeError(
      `${dataset} ${raw?.caseId || '(no caseId)'}: ${errors.join('; ')}`
    );
  }

  return Object.freeze({
    caseId: raw.caseId,
    description: raw.description,
    dataset,
    resource,
    origin,
    seed: raw.seed ?? null,
    preconditions: Object.freeze([...(raw.preconditions || [])]),
    payload: raw.payload,
    expectedStatus: Object.freeze(toStatusList(raw.expectedStatus)),
    expectedSchemaName:
      typeof raw.expectedSchema === 'string' ? raw.expectedSchema : 'inline',
    expectedSchema: resolveSchema(raw.expectedSchema),
    businessRules: Object.freeze([...raw.businessRules]),
  });
}

function assertUniqueCaseIds(records) {
  const seen = new Set();
  for (const { caseId } of records) {
    if (seen.has(caseId)) {
      throw new TypeError(`Duplicate caseId: ${caseId}`);
    }
    seen.add(caseId);
  }
  return records;
}

module.exports = {
  RESOURCE_PRECONDITIONS,
  assertUniqueCaseIds,
  normalizeRecord,
};
