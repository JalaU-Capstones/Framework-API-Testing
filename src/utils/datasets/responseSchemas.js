// Lightweight response schemas. A schema is one of:
//   { type: 'string', minLength? }
//   { type: 'object', required: { field: 'string' | 'number' | ... } }
//   { anyOf: [schema, ...] }
// Field types may be unions such as 'string|null'.
const RESPONSE_SCHEMAS = Object.freeze({
  checklist: {
    type: 'object',
    required: {
      id: 'string',
      name: 'string',
      idBoard: 'string',
      idCard: 'string',
      pos: 'number',
      checkItems: 'array',
    },
  },
  checkItem: {
    type: 'object',
    required: {
      id: 'string',
      name: 'string',
      idChecklist: 'string',
      state: 'string',
      pos: 'number',
    },
  },
  board: {
    type: 'object',
    required: {
      id: 'string',
      name: 'string',
      desc: 'string',
      closed: 'boolean',
      idOrganization: 'string',
      prefs: 'object',
      url: 'string',
    },
  },
  card: {
    type: 'object',
    required: {
      id: 'string',
      name: 'string',
      desc: 'string',
      idList: 'string',
      idBoard: 'string',
      idLabels: 'array',
      closed: 'boolean',
      pos: 'number',
      due: 'string|null',
      url: 'string',
    },
  },
  label: {
    type: 'object',
    required: {
      id: 'string',
      idBoard: 'string',
      name: 'string',
      color: 'string|null',
    },
  },
  // Trello answers most validation errors with a text/plain body, and some
  // with a JSON object carrying a message.
  error: {
    anyOf: [
      { type: 'string', minLength: 1 },
      { type: 'object', required: { message: 'string' } },
    ],
  },
});

function typeOf(value) {
  if (value === null) {
    return 'null';
  }
  return Array.isArray(value) ? 'array' : typeof value;
}

function validateAgainst(value, schema, path) {
  if (schema.anyOf) {
    const attempts = schema.anyOf.map((option) =>
      validateAgainst(value, option, path)
    );
    return attempts.some((errors) => errors.length === 0)
      ? []
      : [`${path} matches none of the allowed schemas`];
  }

  if (typeOf(value) !== schema.type) {
    return [`${path} must be ${schema.type}; received ${typeOf(value)}`];
  }

  if (schema.type === 'string' && value.length < (schema.minLength || 0)) {
    return [`${path} must have at least ${schema.minLength} characters`];
  }

  return Object.entries(schema.required || {}).flatMap(([field, types]) => {
    const actual = typeOf(value[field]);
    return types.split('|').includes(actual)
      ? []
      : [`${path}.${field} must be ${types}; received ${actual}`];
  });
}

// Returns an empty array when the body matches; otherwise readable errors.
function validateSchema(body, schema) {
  return validateAgainst(body, schema, 'body');
}

function resolveSchema(reference) {
  if (typeof reference === 'string') {
    const schema = RESPONSE_SCHEMAS[reference];
    if (!schema) {
      throw new TypeError(`Unknown response schema: ${reference}`);
    }
    return schema;
  }
  if (reference && typeof reference === 'object') {
    return reference;
  }
  throw new TypeError('expectedSchema must be a schema name or object');
}

module.exports = { RESPONSE_SCHEMAS, resolveSchema, validateSchema };
