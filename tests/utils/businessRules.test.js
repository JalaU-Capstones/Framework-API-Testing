const {
  evaluateBusinessRules,
  parseRule,
} = require('../../src/utils/datasets/businessRules');

const checklistResult = {
  payload: { name: 'QA' },
  variables: { cardId: 'c1', boardId: 'b1' },
  response: {
    status: 200,
    data: { id: 'k1', name: 'QA', idCard: 'c1', idBoard: 'b1', checkItems: [] },
  },
  related: { cardChecklists: [{ id: 'k1' }] },
};

describe('[type:unit][area:utils][importance:medium][suite:regression] Business rules', () => {
  it('Should split rule names and arguments', () => {
    expect(parseRule('cardChecklistCount:1')).toEqual({
      name: 'cardChecklistCount',
      argument: '1',
    });
    expect(parseRule('isOpen')).toEqual({
      name: 'isOpen',
      argument: undefined,
    });
  });

  it('Should pass every checklist rule for a correct response', () => {
    expect(
      evaluateBusinessRules(
        [
          'nameMatchesPayload',
          'checklistOnPreconditionCard',
          'checklistHasNoItems',
          'cardChecklistCount:1',
        ],
        checklistResult
      )
    ).toEqual([]);
  });

  it('Should report each violated rule', () => {
    const wrong = {
      ...checklistResult,
      response: { data: { name: 'Other', idCard: 'c2', checkItems: [{}] } },
      related: {},
    };
    expect(
      evaluateBusinessRules(
        [
          'nameMatchesPayload',
          'checklistOnPreconditionCard',
          'checklistHasNoItems',
          'cardChecklistCount:1',
        ],
        wrong
      ).map(({ rule }) => rule)
    ).toEqual([
      'nameMatchesPayload',
      'checklistOnPreconditionCard',
      'checklistHasNoItems',
      'cardChecklistCount:1',
    ]);
    expect(() => evaluateBusinessRules(['nope'], wrong)).toThrow('nope');
  });

  it.each([
    [true, 'complete'],
    ['true', 'complete'],
    [false, 'incomplete'],
    [undefined, 'incomplete'],
  ])('Should expect checked=%s to give state %s', (checked, state) => {
    const result = {
      payload: { checked },
      variables: { checklistId: 'k1' },
      response: { data: { state, idChecklist: 'k1' } },
      related: { checklistItems: [{}] },
    };
    expect(
      evaluateBusinessRules(
        [
          'checkItemStateMatchesChecked',
          'checkItemInPreconditionChecklist',
          'checklistItemCount:1',
        ],
        result
      )
    ).toEqual([]);
  });

  it('Should match error fields case-insensitively in text or JSON bodies', () => {
    const rules = ['errorMentions:idCard', 'noResourceCreated'];
    for (const data of ['invalid value for idcard', { message: 'idCard' }]) {
      expect(evaluateBusinessRules(rules, { response: { data } })).toEqual([]);
    }
    expect(
      evaluateBusinessRules(rules, { response: { data: { id: 'k1' } } })
    ).toHaveLength(2);
  });

  it('Should match Trello invalid-date errors without requiring the field name', () => {
    const rules = [
      'errorMessageEquals:invalid date',
      'errorCodeEquals:ERROR',
      'noResourceCreated',
    ];
    const response = {
      status: 400,
      data: { message: 'invalid date', error: 'ERROR' },
    };

    expect(evaluateBusinessRules(rules, { response })).toEqual([]);
    expect(
      evaluateBusinessRules(rules, {
        response: { ...response, data: { message: 'invalid due date' } },
      })
    ).toEqual([
      {
        rule: 'errorMessageEquals:invalid date',
        message:
          'error message: expected "invalid date", received "invalid due date"',
      },
      {
        rule: 'errorCodeEquals:ERROR',
        message: 'error code: expected "ERROR", received undefined',
      },
    ]);
  });
});
