const CARD_FIXTURES = {
  valid: {
    name: 'Cards Integration Test',
    desc: 'Card created for Cards API integration testing',
  },

  updated: {
    name: 'Updated Cards Integration Test',
  },

  invalid: {
    missingList: {
      name: 'Card Without List',
    },

    malformedList: {
      name: 'Card With Invalid List',
      idList: 'invalid-list-id',
    },
  },
};

module.exports = {
  CARD_FIXTURES,
};
