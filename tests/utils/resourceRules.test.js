const {
  evaluateBusinessRules,
} = require('../../src/utils/datasets/businessRules');

const failing = (rules, result) =>
  evaluateBusinessRules(rules, result).map(({ rule }) => rule);

describe('[type:unit][area:utils][importance:medium][suite:regression] Board rules', () => {
  const result = {
    payload: { prefs_permissionLevel: 'private' },
    variables: { workspaceId: 'w1' },
    response: {
      data: { idOrganization: 'w1', prefs: { permissionLevel: 'private' } },
    },
    related: { boardLists: [], boardLabels: [{}, {}] },
  };
  const rules = [
    'boardInWorkspace',
    'boardPermissionMatchesPayload',
    'boardListCount:0',
    'boardLabelCount:2',
  ];

  it('Should pass for a matching board and fail for a different one', () => {
    expect(failing(rules, result)).toEqual([]);
    expect(
      failing(rules, { ...result, response: { data: {} }, related: {} })
    ).toEqual(rules);
  });
});

describe('[type:unit][area:utils][importance:medium][suite:regression] Card rules', () => {
  const result = {
    payload: { idLabels: ['b', 'a'], due: '2027-01-15T12:00:00Z' },
    variables: { listId: 'l1', boardId: 'b1' },
    response: {
      data: {
        idList: 'l1',
        idBoard: 'b1',
        idLabels: ['a', 'b'],
        due: '2027-01-15T12:00:00.000Z',
        closed: false,
      },
    },
    related: { listCards: [{}] },
  };
  const rules = [
    'cardInPreconditionList',
    'cardLabelsMatchPayload',
    'cardDueMatchesPayload',
    'listCardCount:1',
    'isOpen',
  ];

  it('Should compare labels regardless of order and due dates as instants', () => {
    expect(failing(rules, result)).toEqual([]);
  });

  it('Should report each card mismatch', () => {
    expect(
      failing(rules, {
        ...result,
        response: { data: { idList: 'other', idLabels: [], due: null } },
        related: { listCards: [] },
      })
    ).toEqual(rules);
  });
});

describe('[type:unit][area:utils][importance:medium][suite:regression] Label rules', () => {
  const result = {
    payload: { color: 'green' },
    variables: { boardId: 'b1', baselineLabelCount: 6 },
    response: { data: { idBoard: 'b1', color: 'green' } },
    related: { boardLabels: new Array(7).fill({}) },
  };
  const rules = [
    'labelOnPreconditionBoard',
    'labelColorMatchesPayload',
    'boardLabelCountDelta:1',
  ];

  it('Should compare the label count with the precondition baseline', () => {
    expect(failing(rules, result)).toEqual([]);
    expect(failing(['boardLabelCountDelta:0'], result)).toEqual([
      'boardLabelCountDelta:0',
    ]);
    expect(
      failing(['boardLabelCountDelta:1'], { ...result, related: {} })
    ).toEqual(['boardLabelCountDelta:1']);
  });
});
