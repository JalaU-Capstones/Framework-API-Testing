const trelloClient = require('../../../src/api/trelloClient');
const { testContext } = require('../../../src/context/testContext');
const {
  expectApiErrorPayload,
  expectCheckItemPayload,
  expectChecklistPayload,
  expectDeletePayload,
} = require('./checklistAssertions');
const { CASE_TIMEOUT_MS } = require('./checklistsPerformanceSupport');

const ANY = { validateStatus: () => true };
const MISSING_ID = '000000000000000000000000';
const MAX_NAME = 16384;
const NOT_FOUND = /not found|invalid|does not exist|cannot get/i;
const INVALID = /invalid/i;

// Audit gaps: nested checkItem read/update/delete, positions,
// negative and boundary inputs, and ownership-safe cleanup. Runs offline
// against the mock double and live against the authorized workspace.
function registerChecklistItemTests(scope) {
  const env = () => scope.requireEnv();
  const items = (checklistId) => `/checklists/${checklistId}/checkItems`;
  // Fields travel in the JSON body: a 16 KB name does not fit in a URL
  // (Node answers 431 Request Header Fields Too Large before Trello sees it).
  const addItem = (checklistId, fields) =>
    trelloClient.post(items(checklistId), fields, ANY);
  const cardChecklistIds = async () =>
    (await trelloClient.get(`/cards/${env().cardId}/checklists`, ANY)).data.map(
      ({ id }) => id
    );

  describe('[suite:regression][suite:crud] Nested checkItems lifecycle', () => {
    afterEach(() => scope.cleanupOwnedChecklists());

    it(
      'Should return the check item schema when it is read by ID (CHK-16)',
      async () => {
        const checklist = await scope.createChecklist('CHK16 Nested read');
        const created = await addItem(checklist.id, { name: 'Open the app' });
        const read = await trelloClient.get(
          `${items(checklist.id)}/${created.data.id}`
        );

        expect(created.status).toBe(200);
        expect(read.status).toBe(200);
        expectCheckItemPayload(read.data, {
          id: created.data.id,
          idChecklist: checklist.id,
          name: 'Open the app',
          state: 'incomplete',
        });
      },
      CASE_TIMEOUT_MS
    );

    it(
      'Should complete and rename a check item when it is updated through its card (CHK-17)',
      async () => {
        const checklist = await scope.createChecklist('CHK17 Nested update');
        const { data: item } = await addItem(checklist.id, { name: 'Draft' });
        const update = await trelloClient.put(
          `/cards/${env().cardId}/checkItem/${item.id}`,
          null,
          { params: { state: 'complete', name: 'Final' } }
        );
        const lookup = await trelloClient.get(`/checklists/${checklist.id}`);

        expect(update.status).toBe(200);
        expectCheckItemPayload(update.data, {
          id: item.id,
          name: 'Final',
          state: 'complete',
        });
        expectChecklistPayload(lookup.data, { id: checklist.id });
        expect(lookup.data.checkItems[0]).toMatchObject({ state: 'complete' });
      },
      CASE_TIMEOUT_MS
    );

    it(
      'Should leave the checklist empty when its only check item is deleted (CHK-18)',
      async () => {
        const checklist = await scope.createChecklist('CHK18 Nested delete');
        const { data: item } = await addItem(checklist.id, { name: 'Remove' });
        const deletion = await trelloClient.delete(
          `${items(checklist.id)}/${item.id}`
        );
        const missing = await trelloClient.get(
          `${items(checklist.id)}/${item.id}`,
          ANY
        );
        const remaining = await trelloClient.get(items(checklist.id));

        expect(deletion.status).toBe(200);
        expectDeletePayload(deletion.data);
        expect(missing.status).toBe(404);
        expect(remaining.data).toEqual([]);
      },
      CASE_TIMEOUT_MS
    );

    it(
      'Should order check items when top and bottom positions are requested (CHK-19)',
      async () => {
        const checklist = await scope.createChecklist('CHK19 Positions');
        const middle = await addItem(checklist.id, { name: 'Middle' });
        const bottom = await addItem(checklist.id, {
          name: 'Bottom',
          pos: 'bottom',
        });
        const top = await addItem(checklist.id, { name: 'Top', pos: 'top' });
        const { data } = await trelloClient.get(items(checklist.id));

        expect(top.data.pos).toBeLessThan(middle.data.pos);
        expect(bottom.data.pos).toBeGreaterThan(middle.data.pos);
        const byPos = [...data].sort((a, b) => a.pos - b.pos);
        expect(byPos.map(({ name }) => name)).toEqual([
          'Top',
          'Middle',
          'Bottom',
        ]);
      },
      CASE_TIMEOUT_MS
    );
  });

  describe('[suite:regression][suite:negative] Checklist negative and boundary inputs', () => {
    afterEach(() => scope.cleanupOwnedChecklists());

    it.each([
      { label: 'missing', idCard: undefined },
      { label: 'malformed', idCard: 'not-a-card' },
    ])(
      'Should reject the checklist and create nothing when idCard is $label (CHK-20)',
      async ({ idCard }) => {
        const before = await cardChecklistIds();
        const response = await trelloClient.post('/checklists', null, {
          ...ANY,
          params: { name: 'CHK20 Orphan', idCard },
        });

        expect(response.status).toBe(400);
        expectApiErrorPayload(response.data, INVALID);
        expect(await cardChecklistIds()).toEqual(before);
      },
      CASE_TIMEOUT_MS
    );

    it(
      'Should reject a check item when its name is empty (CHK-21)',
      async () => {
        const checklist = await scope.createChecklist('CHK21 Empty item');
        const response = await addItem(checklist.id, { name: '' });

        expect(response.status).toBe(400);
        expectApiErrorPayload(response.data, INVALID);
      },
      CASE_TIMEOUT_MS
    );

    it(
      'Should reject the update when the state is unknown and report a missing item (CHK-23)',
      async () => {
        const checklist = await scope.createChecklist('CHK23 Bad state');
        const { data: item } = await addItem(checklist.id, { name: 'Item' });
        const badState = await trelloClient.put(
          `/cards/${env().cardId}/checkItem/${item.id}`,
          null,
          { ...ANY, params: { state: 'done' } }
        );
        const missing = await trelloClient.get(
          `${items(checklist.id)}/${MISSING_ID}`,
          ANY
        );

        expect(badState.status).toBe(400);
        expect(missing.status).toBe(404);
        expectApiErrorPayload(missing.data, NOT_FOUND);
      },
      CASE_TIMEOUT_MS
    );
  });

  describe('[suite:regression][suite:boundary] Checklist name boundary', () => {
    afterEach(() => scope.cleanupOwnedChecklists());

    it(
      'Should accept a check item when its name has the 16384 character limit (CHK-22)',
      async () => {
        const checklist = await scope.createChecklist('CHK22 Long name');
        const atLimit = await addItem(checklist.id, {
          name: 'n'.repeat(MAX_NAME),
        });

        expect(atLimit.status).toBe(200);
        expect(atLimit.data.name).toHaveLength(MAX_NAME);
      },
      CASE_TIMEOUT_MS
    );
  });

  describe('[suite:regression][suite:cleanup] Checklist ownership and cleanup', () => {
    it(
      'Should delete only registered checklists when owned cleanup runs (CHK-24)',
      async () => {
        const owned = await scope.createChecklist('CHK24 Owned');
        const foreign = await trelloClient.post('/checklists', null, {
          params: { name: 'CHK24 Not registered', idCard: env().cardId },
        });

        expect(testContext.isOwned('checklists', owned.id)).toBe(true);
        expect(testContext.isOwned('checklists', foreign.data.id)).toBe(false);
        await scope.cleanupOwnedChecklists();
        const remaining = await cardChecklistIds();

        expect(remaining).not.toContain(owned.id);
        expect(remaining).toContain(foreign.data.id);
        expect(testContext.getResources('checklists')).not.toContain(owned.id);
        // The unregistered checklist lives on the run's own card: it goes away
        // with the owned board (live) or the mock, never by ID from here.
      },
      CASE_TIMEOUT_MS
    );
  });
}

module.exports = { registerChecklistItemTests };
