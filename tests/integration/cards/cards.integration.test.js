const { setupCard, cleanupTrackedResources } = require('../../../src/hooks');

const { registerCreateTests } = require('./cards.create.integration');

const { registerReadTests } = require('./cards.read.integration');

const {
  registerUpdateDeleteTests,
} = require('./cards.update-delete.integration');

const { registerNegativeTests } = require('./cards.negative.integration');

const { reportLatency } = require('./cardsTestSupport');

jest.setTimeout(30000);
require('./cardsPerformanceSupport').describeCardsPerformance();

describe('[type:integration][area:cards][importance:high] Cards API', () => {
  let fixture;

  beforeAll(async () => {
    fixture = await setupCard();

    if (!fixture?.board?.id || !fixture?.list?.id || !fixture?.card?.id) {
      throw new Error(
        'Cards precondition failed: board, list or card was not created.'
      );
    }
  });

  afterAll(async () => {
    try {
      await cleanupTrackedResources();
    } finally {
      reportLatency();
    }
  });

  registerCreateTests(() => fixture);
  registerReadTests(() => fixture);
  registerUpdateDeleteTests(() => fixture);
  registerNegativeTests();
});

// Mantener los tests de datasets existentes.
require('../datasetSuite').describeDatasets(['cards']);
