function expectLabelPayload(payload, expected) {
  expect(payload).not.toBeNull();
  expect(Array.isArray(payload)).toBe(false);
  expect(payload).toEqual(
    expect.objectContaining({
      id: expect.any(String),
      name: expect.any(String),
      idBoard: expect.any(String),
      ...expected,
    })
  );
  expect(typeof payload.id).toBe('string');
  expect(typeof payload.name).toBe('string');
  expect(typeof payload.idBoard).toBe('string');
  if (Object.hasOwn(payload, 'color')) {
    expect(payload.color === null || typeof payload.color === 'string').toBe(
      true
    );
  }
  if (Object.hasOwn(payload, 'uses')) {
    expect(typeof payload.uses).toBe('number');
  }
}

function expectApiErrorPayload(payload, messagePattern) {
  if (typeof payload === 'string') {
    expect(payload).toMatch(messagePattern);
    return;
  }
  expect(payload).toEqual(
    expect.objectContaining({
      error: expect.any(String),
      message: expect.any(String),
    })
  );
  expect(`${payload.error} ${payload.message}`).toMatch(messagePattern);
}

function expectDeletePayload(payload) {
  expect(payload).toBeTruthy();
  expect(typeof payload).toBe('object');
  expect(Array.isArray(payload)).toBe(false);
  if (Object.hasOwn(payload || {}, 'limits')) {
    expect(payload.limits).not.toBeNull();
  }
}

module.exports = {
  expectApiErrorPayload,
  expectDeletePayload,
  expectLabelPayload,
};
