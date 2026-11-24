const { RESOURCE_RULES, expectEqual } = require('./resourceRules');

// Named business rules. A record lists rules such as "isOpen" or, with an
// argument, "listCardCount:1". Rules shared by every resource live here;
// module-specific rules live in resourceRules.js.
function errorText(data) {
  return typeof data === 'string' ? data : data?.message || '';
}

const SHARED_RULES = {
  nameMatchesPayload: ({ payload, response }) =>
    expectEqual('name', response.data?.name, payload.name),
  descMatchesPayload: ({ payload, response }) =>
    expectEqual('desc', response.data?.desc, payload.desc ?? ''),
  isOpen: ({ response }) => expectEqual('closed', response.data?.closed, false),
  noResourceCreated: ({ response }) =>
    response.data?.id === undefined
      ? null
      : `a resource was created with id ${response.data.id}`,
  errorMentions: ({ response }, field) =>
    errorText(response.data).toLowerCase().includes(field.toLowerCase())
      ? null
      : `error body does not mention "${field}": ${JSON.stringify(response.data)}`,
  errorMessageEquals: ({ response }, expected) =>
    response.data?.message === expected
      ? null
      : `error message: expected ${JSON.stringify(expected)}, received ${JSON.stringify(response.data?.message)}`,
  errorCodeEquals: ({ response }, expected) =>
    response.data?.error === expected
      ? null
      : `error code: expected ${JSON.stringify(expected)}, received ${JSON.stringify(response.data?.error)}`,
};

const BUSINESS_RULES = Object.freeze({ ...SHARED_RULES, ...RESOURCE_RULES });

function parseRule(rule) {
  const [name, ...rest] = String(rule).split(':');
  return { name, argument: rest.length > 0 ? rest.join(':') : undefined };
}

function assertKnownRule(rule) {
  if (!Object.hasOwn(BUSINESS_RULES, parseRule(rule).name)) {
    throw new TypeError(`Unknown business rule: ${rule}`);
  }
}

// Returns [] when every rule holds, otherwise [{ rule, message }].
function evaluateBusinessRules(rules, result) {
  return rules.flatMap((rule) => {
    assertKnownRule(rule);
    const { name, argument } = parseRule(rule);
    const message = BUSINESS_RULES[name](result, argument);
    return message ? [{ rule, message }] : [];
  });
}

module.exports = {
  BUSINESS_RULES,
  assertKnownRule,
  evaluateBusinessRules,
  parseRule,
};
