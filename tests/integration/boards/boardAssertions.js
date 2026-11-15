const ID = /^[0-9a-f]{24}$/i;

const BOARD_SCHEMA = expect.objectContaining({
  id: expect.stringMatching(ID),
  name: expect.any(String),
  desc: expect.any(String),
  closed: expect.any(Boolean),
});
const LIST_SCHEMA = expect.objectContaining({
  id: expect.stringMatching(ID),
  name: expect.any(String),
  idBoard: expect.stringMatching(ID),
  closed: expect.any(Boolean),
  pos: expect.any(Number),
});

function expectJson(response) {
  expect(response.headers['content-type']).toEqual(
    expect.stringContaining('application/json')
  );
}

module.exports = { BOARD_SCHEMA, LIST_SCHEMA, expectJson };
