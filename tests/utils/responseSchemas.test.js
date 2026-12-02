const {
  RESPONSE_SCHEMAS,
  resolveSchema,
  validateSchema,
} = require('../../src/utils/datasets/responseSchemas');

const checklist = {
  id: 'k1',
  name: 'QA',
  idBoard: 'b1',
  idCard: 'c1',
  pos: 16384,
  checkItems: [],
};

describe('[type:unit][area:datasets][importance:medium][suite:regression] Response schemas', () => {
  it('Should accept a body that matches the schema', () => {
    expect(validateSchema(checklist, RESPONSE_SCHEMAS.checklist)).toEqual([]);
  });

  it('Should report every field with the wrong type', () => {
    expect(
      validateSchema(
        { ...checklist, pos: '1', checkItems: null },
        RESPONSE_SCHEMAS.checklist
      )
    ).toEqual([
      'body.pos must be number; received string',
      'body.checkItems must be array; received null',
    ]);
    expect(validateSchema('text', RESPONSE_SCHEMAS.checkItem)).toEqual([
      'body must be object; received string',
    ]);
  });

  it('Should accept text or JSON error bodies but not empty ones', () => {
    const { error } = RESPONSE_SCHEMAS;
    expect(validateSchema('invalid value for idCard', error)).toEqual([]);
    expect(validateSchema({ message: 'invalid' }, error)).toEqual([]);
    expect(validateSchema('', error)).toEqual([
      'body matches none of the allowed schemas',
    ]);
  });

  it('Should resolve schema names and inline schemas', () => {
    expect(resolveSchema('checkItem')).toBe(RESPONSE_SCHEMAS.checkItem);
    expect(resolveSchema({ type: 'string' })).toEqual({ type: 'string' });
    expect(() => resolveSchema('unknown')).toThrow('Unknown response schema');
    expect(() => resolveSchema(7)).toThrow('schema name or object');
  });
});
