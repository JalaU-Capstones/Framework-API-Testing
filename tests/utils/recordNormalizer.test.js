const {
  assertUniqueCaseIds,
  normalizeRecord,
} = require('../../src/utils/datasets/recordNormalizer');

const VALID_RECORD = {
  caseId: 'CHK-TEST-01',
  description: 'valid record',
  payload: { name: 'QA', idCard: '{{cardId}}' },
  expectedStatus: 200,
  expectedSchema: 'checklist',
  businessRules: ['nameMatchesPayload'],
};
const normalize = (raw, resource = 'checklists') =>
  normalizeRecord(raw, { dataset: 'unit', resource });

describe('[type:unit][area:datasets][importance:medium][suite:regression] Record normalization', () => {
  it('Should produce the common record shape', () => {
    expect(normalize(VALID_RECORD)).toMatchObject({
      caseId: 'CHK-TEST-01',
      dataset: 'unit',
      resource: 'checklists',
      origin: 'fixture',
      seed: null,
      preconditions: [],
      payload: VALID_RECORD.payload,
      expectedStatus: [200],
      expectedSchemaName: 'checklist',
      expectedSchema: expect.objectContaining({ type: 'object' }),
      businessRules: ['nameMatchesPayload'],
    });
  });

  it('Should allow {{checklistId}} only for check items', () => {
    const record = {
      ...VALID_RECORD,
      payload: { idChecklist: '{{checklistId}}' },
    };
    expect(normalize(record, 'checkItems').payload).toEqual(record.payload);
    expect(() => normalize(record)).toThrow('checklistId');
  });

  it('Should allow the optional label precondition only for cards', () => {
    const record = {
      ...VALID_RECORD,
      preconditions: ['label'],
      payload: { idList: '{{listId}}', idLabels: ['{{labelId}}'] },
    };
    expect(normalize(record, 'cards').preconditions).toEqual(['label']);
    expect(() => normalize(record)).toThrow('unknown preconditions: label');
  });

  it.each([
    [{ caseId: 'bad id' }, 'caseId'],
    [{ description: '' }, 'description is required'],
    [{ payload: null }, 'payload must be an object'],
    [{ expectedStatus: '200' }, 'expectedStatus'],
    [{ expectedStatus: [] }, 'expectedStatus'],
    [{ expectedSchema: undefined }, 'expectedSchema is required'],
    [{ expectedSchema: 'unknown' }, 'Unknown response schema'],
    [{ businessRules: undefined }, 'businessRules is required'],
    [{ businessRules: 'nameMatchesPayload' }, 'businessRules must be an array'],
    [{ businessRules: ['madeUp'] }, 'Unknown business rule: madeUp'],
    [{ preconditions: ['magic'] }, 'unknown preconditions: magic'],
    [{ preconditions: 'card' }, 'preconditions must be an array'],
  ])('Should reject invalid record %#', (override, message) => {
    expect(() => normalize({ ...VALID_RECORD, ...override })).toThrow(message);
  });

  it('Should reject unsupported resources and duplicate caseIds', () => {
    expect(() => normalize(VALID_RECORD, 'members')).toThrow(
      'unsupported resource members'
    );
    expect(() =>
      assertUniqueCaseIds([{ caseId: 'A-1' }, { caseId: 'A-1' }])
    ).toThrow('Duplicate caseId: A-1');
  });
});
