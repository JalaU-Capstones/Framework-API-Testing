// Records never contain real Trello IDs. They reference runtime values with
// placeholders such as "{{listId}}"; the values come from the preconditions
// created for that record and bound in the test context.
const PLACEHOLDER = /\{\{(\w+)\}\}/g;

function listPlaceholders(value) {
  if (typeof value === 'string') {
    return [...value.matchAll(PLACEHOLDER)].map((match) => match[1]);
  }
  if (Array.isArray(value)) {
    return value.flatMap(listPlaceholders);
  }
  if (value && typeof value === 'object') {
    return Object.values(value).flatMap(listPlaceholders);
  }
  return [];
}

function resolveString(text, variables) {
  return text.replace(PLACEHOLDER, (placeholder) => {
    const name = placeholder.slice(2, -2);
    if (typeof variables[name] !== 'string') {
      throw new TypeError(`Placeholder {{${name}}} has no string value`);
    }
    return variables[name];
  });
}

// Resolves placeholders and removes null fields. In datasets, null means
// "do not send this parameter", which is how missing-field cases are written.
function resolvePayload(value, variables = {}) {
  if (typeof value === 'string') {
    return resolveString(value, variables);
  }
  if (Array.isArray(value)) {
    return value.map((item) => resolvePayload(item, variables));
  }
  if (value && typeof value === 'object') {
    return Object.fromEntries(
      Object.entries(value)
        .filter(([, item]) => item !== null)
        .map(([key, item]) => [key, resolvePayload(item, variables)])
    );
  }
  return value;
}

module.exports = { listPlaceholders, resolvePayload };
