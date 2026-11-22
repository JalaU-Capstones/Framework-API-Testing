// Per-module generation specs used by datasetFactory.js: boundary cases a
// static fixture would miss, and the payload of each seeded valid variation.
const CARD_TEXT_LIMIT = 16384; // documented limit for card name and desc
const LABEL_COLORS = Object.freeze([
  'green',
  'yellow',
  'orange',
  'red',
  'purple',
  'blue',
  'sky',
  'lime',
  'pink',
  'black',
]);
// Letters, digits, accents, emoji and punctuation; no control characters.
const ALPHABET =
  'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789 áéíóúñÑü-_.,;:!?¿¡()#&@%+=/✅🚀🎉😊';

const SUCCESS = {
  boards: ['nameMatchesPayload', 'isOpen', 'boardInWorkspace'],
  cards: [
    'nameMatchesPayload',
    'descMatchesPayload',
    'isOpen',
    'cardInPreconditionList',
    'listCardCount:1',
  ],
  labels: [
    'nameMatchesPayload',
    'labelColorMatchesPayload',
    'labelOnPreconditionBoard',
    'boardLabelCountDelta:1',
  ],
  checklists: [
    'nameMatchesPayload',
    'checklistOnPreconditionCard',
    'checklistHasNoItems',
    'cardChecklistCount:1',
  ],
};
const SCHEMA = {
  boards: 'board',
  cards: 'card',
  labels: 'label',
  checklists: 'checklist',
};
const PARENT = {
  boards: { idOrganization: '{{workspaceId}}' },
  cards: { idList: '{{listId}}' },
  labels: { idBoard: '{{boardId}}' },
  checklists: { idCard: '{{cardId}}' },
};

function valid(resource, caseId, description, payload) {
  return {
    caseId,
    description: `valid: ${description}`,
    payload: { ...PARENT[resource], ...payload },
    expectedStatus: 200,
    expectedSchema: SCHEMA[resource],
    businessRules: SUCCESS[resource],
  };
}

function rejected(resource, caseId, description, payload, field) {
  return {
    ...valid(resource, caseId, description, payload),
    description: `invalid: ${description}`,
    expectedStatus: 400,
    expectedSchema: 'error',
    businessRules: [`errorMentions:${field}`, 'noResourceCreated'],
  };
}

const SPECS = {
  boards: {
    prefix: 'BOARD',
    boundaries: () => [
      valid('boards', 'BOARD-GEN-B01', 'long name with 512 characters', {
        name: `SQE3 DDT-BOARD-GEN-B01 ${'L'.repeat(489)}`,
      }),
    ],
    seeded: (random, caseId) => ({
      name: `SQE3 DDT-${caseId} ${random.text(random.integer(1, 60), ALPHABET).trim()}`.trim(),
      desc: random.text(random.integer(0, 200), ALPHABET),
      defaultLists: false,
    }),
  },
  cards: {
    prefix: 'CARD',
    boundaries: () => [
      valid('cards', 'CARD-GEN-B01', 'name with 1 character', { name: 'a' }),
      valid('cards', 'CARD-GEN-B02', `name at ${CARD_TEXT_LIMIT} characters`, {
        name: 'N'.repeat(CARD_TEXT_LIMIT),
      }),
      rejected(
        'cards',
        'CARD-GEN-B03',
        `name over ${CARD_TEXT_LIMIT} characters`,
        { name: 'N'.repeat(CARD_TEXT_LIMIT + 1) },
        'name'
      ),
      valid('cards', 'CARD-GEN-B04', `desc at ${CARD_TEXT_LIMIT} characters`, {
        name: 'Boundary desc',
        desc: 'D'.repeat(CARD_TEXT_LIMIT),
      }),
      rejected(
        'cards',
        'CARD-GEN-B05',
        `desc over ${CARD_TEXT_LIMIT} characters`,
        { name: 'Boundary desc', desc: 'D'.repeat(CARD_TEXT_LIMIT + 1) },
        'desc'
      ),
    ],
    seeded: (random) => ({
      name: random.text(random.integer(1, 120), ALPHABET).trim() || 'seeded',
      desc: random.text(random.integer(0, 300), ALPHABET),
      pos: random.pick(['top', 'bottom']),
    }),
  },
  labels: {
    prefix: 'LABEL',
    // One case per documented color: the full valid-value matrix.
    boundaries: () =>
      LABEL_COLORS.map((color, index) =>
        valid(
          'labels',
          `LABEL-GEN-C${String(index + 1).padStart(2, '0')}`,
          `documented color ${color}`,
          { name: `Color ${color}`, color }
        )
      ),
    seeded: (random) => ({
      name: random.text(random.integer(1, 40), ALPHABET).trim() || 'seeded',
      color: random.pick(LABEL_COLORS),
    }),
  },
  checklists: {
    prefix: 'CHK',
    boundaries: () => [
      valid('checklists', 'CHK-GEN-B01', 'name with 1 character', {
        name: 'a',
      }),
      valid('checklists', 'CHK-GEN-B02', 'long name with 512 characters', {
        name: 'L'.repeat(512),
      }),
      valid('checklists', 'CHK-GEN-B03', 'smallest positive integer pos', {
        name: 'Position one',
        pos: 1,
      }),
    ],
    seeded: (random) => ({
      name: random.text(random.integer(1, 80), ALPHABET).trim() || 'seeded',
      pos: random.pick(['top', 'bottom']),
    }),
  },
};

module.exports = { CARD_TEXT_LIMIT, LABEL_COLORS, SPECS, valid };
