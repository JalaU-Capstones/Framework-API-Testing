const { mockMode, describe } = require('../integrationMode')();
const { setupCard, cleanupTrackedResources } = require('../../../src/hooks');

const { registerCreateTests } = require('./cards.create.integration');

const { registerReadTests } = require('./cards.read.integration');

const {
  registerUpdateDeleteTests,
} = require('./cards.update-delete.integration');

const { registerNegativeTests } = require('./cards.negative.integration');

const { reportLatency } = require('./cardsTestSupport');
const cardService = require('../../../src/cards/cardService');
const configuration = require('../../../src/config/configuration');
const { testContext } = require('../../../src/context/testContext');
const { getBoardLists } = require('../../../src/hooks');
const {
  trackCreated,
  releaseDeleted,
} = require('../../../src/hooks/hookUtils');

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

  it('[suite:performance] Should exercise card service operations through the live client', async () => {
    const cardId = fixture.card.id;
    expect((await cardService.getCard(cardId)).status).toBe(200);
    expect((await cardService.getCardField(cardId, 'name')).status).toBe(200);
    expect((await cardService.getCardActions(cardId)).status).toBe(200);
    expect((await cardService.getCardBoard(cardId)).status).toBe(200);
    expect((await cardService.getCardList(cardId)).status).toBe(200);
    const lists = await getBoardLists(fixture.board.id);
    expect(lists).toEqual(
      expect.arrayContaining([expect.objectContaining({ id: fixture.list.id })])
    );
    expect(
      (await cardService.updateCard(cardId, { desc: 'Coverage verification' }))
        .status
    ).toBe(200);
  });

  it('[suite:crud] Should create and delete an owned card through the service and normalize its missing response', async () => {
    const name = testContext.ownedName('Card service lifecycle');
    const created = await cardService.createCard({
      name,
      idList: fixture.list.id,
    });
    trackCreated('cards', created.data, name, fixture.list.id);
    expect(created.status).toBe(200);
    expect((await cardService.getCard(created.data.id)).data.name).toBe(name);
    const removed = await cardService.deleteCard(created.data.id);
    expect(removed.status).toBe(200);
    releaseDeleted('cards', created.data.id, removed.data);
    expect((await cardService.getCard(created.data.id)).status).toBe(404);
  });

  it('[suite:configuration] Should expose configuration and track run context', () => {
    expect(configuration.trelloWorkspaceId).toBe(
      process.env.TRELLO_WORKSPACE_ID
    );
    expect(configuration.trelloBaseUrl).toBeTruthy();
    expect(configuration.testLogDirectory).toBeTruthy();
    expect(configuration.testReportDirectory).toBeTruthy();
    expect(testContext.snapshot().resources.cards).toContain(fixture.card.id);
  });

  it('[suite:configuration][suite:negative] Should validate configuration integer values', () => {
    const saved = process.env.TEST_LOG_MAX_AGE_DAYS;
    process.env.TEST_LOG_MAX_AGE_DAYS = '-1';
    jest.resetModules();
    expect(
      () => require('../../../src/config/configuration').testLogMaxAgeDays
    ).toThrow(/non-negative integer/);
    process.env.TEST_LOG_MAX_AGE_DAYS = saved || '';
  });

  it('[suite:negative] Should guard invalid card and list identifiers', async () => {
    await expect(cardService.getCard('')).rejects.toThrow(
      'cardId must be a non-empty string'
    );
    await expect(getBoardLists('')).rejects.toThrow(
      'boardId must be a non-empty string'
    );
  });

  registerCreateTests(() => fixture);
  registerReadTests(() => fixture);
  registerUpdateDeleteTests(() => fixture);
  registerNegativeTests(() => fixture);
});

// Mantener los tests de datasets existentes.
if (!mockMode) require('../datasetSuite').describeDatasets(['cards']);
require('./cards.scope.integration').describeCardsScope();
require('./cards.payload.integration').describeCardsPayload();
