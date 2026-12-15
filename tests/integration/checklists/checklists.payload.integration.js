const trelloClient = require('../../../src/api/trelloClient');
const {
  CASE_TIMEOUT_MS,
  MEASUREMENT_BOUNDARIES,
  summarizeByEndpoint,
  timed,
  maybeWriteReport,
  publicSample,
  requireFixture,
} = require('./checklistsPerformanceSupport');

const LATENCY_CEILING_MS = 5000;
const ITEMS_PER_BAND = 3;
// Same endpoint and item count per band; only the item name size changes,
// so the latency difference can be attributed to payload size.
const BANDS = [
  ['small', 32],
  ['medium', 1024],
  ['large', 8192],
];

function registerChecklistPayloadTests(scope) {
  const samplesPerBand = () => (scope.mockMode ? 5 : 2);
  const getChecklist = (id, endpoint, params) =>
    timed({
      url: `/checklists/${id}`,
      endpoint,
      params,
    });

  async function checklistWithItems(label, nameLength) {
    const checklist = await scope.createChecklist(`Payload ${label}`);
    for (let index = 0; index < ITEMS_PER_BAND; index += 1) {
      await trelloClient.post(`/checklists/${checklist.id}/checkItems`, {
        name: `${index}`.padEnd(nameLength, 'x'),
      });
    }
    return checklist;
  }

  describe('[suite:performance] Checklist payload bands and response size', () => {
    afterAll(() => scope.cleanupOwnedChecklists());

    it(
      'Should grow the payload by band when the same checklist endpoint is read (CHK-25)',
      async () => {
        requireFixture('checklists:payload-bands');
        const samples = [];
        const bands = [];
        for (const [band, nameLength] of BANDS) {
          const checklist = await checklistWithItems(band, nameLength);
          const endpoint = `/checklists/{id} [${band}]`;
          const bandSamples = [];
          for (let index = 0; index < samplesPerBand(); index += 1) {
            bandSamples.push(await getChecklist(checklist.id, endpoint));
          }
          bandSamples.forEach((sample) => {
            expect(sample.status).toBe(200);
            expect(sample.latencyMs).toBeLessThanOrEqual(LATENCY_CEILING_MS);
            expect(sample.data.checkItems).toHaveLength(ITEMS_PER_BAND);
          });
          samples.push(...bandSamples);
          bands.push({ band, nameLength, bytes: bandSamples[0].payloadBytes });
        }
        const perEndpoint = summarizeByEndpoint(samples);
        process.stdout.write(`[checklists payload] ${JSON.stringify(bands)}\n`);
        maybeWriteReport(
          {
            module: 'checklists',
            kind: 'payload-bands',
            environment: scope.environment(),
            bands,
            perEndpoint,
            httpSamples: samples.map(publicSample),
            measurementBoundaries: MEASUREMENT_BOUNDARIES,
          },
          'checklists-payload-bands.json'
        );

        expect(bands[1].bytes).toBeGreaterThan(bands[0].bytes);
        expect(bands[2].bytes).toBeGreaterThan(bands[1].bytes);
        expect(bands[2].bytes).toBeGreaterThanOrEqual(ITEMS_PER_BAND * 8192);
        Object.values(perEndpoint).forEach((metrics) => {
          expect(metrics.sampleCount).toBe(samplesPerBand());
          expect(metrics.statusCounts).toEqual({ 200: samplesPerBand() });
        });
      },
      CASE_TIMEOUT_MS
    );

    it(
      'Should shrink the response when fields and checkItems filters are used (CHK-26)',
      async () => {
        requireFixture('checklists:payload-filters');
        const checklist = await checklistWithItems('filters', 512);
        const full = await getChecklist(checklist.id, '/checklists/{id}');
        const narrow = await getChecklist(
          checklist.id,
          '/checklists/{id}?fields=name',
          { fields: 'name', checkItems: 'none' }
        );
        const withoutItems = await getChecklist(
          checklist.id,
          '/checklists/{id}?checkItems=none',
          { checkItems: 'none' }
        );
        const items = await timed({
          url: `/checklists/${checklist.id}/checkItems`,
          endpoint: '/checklists/{id}/checkItems',
        });

        expect(narrow.data).toMatchObject({ id: checklist.id });
        expect(narrow.data.checkItems).toBeUndefined();
        expect(narrow.payloadBytes).toBeLessThan(withoutItems.payloadBytes);
        expect(withoutItems.payloadBytes).toBeLessThan(full.payloadBytes);
        expect(items.data).toHaveLength(ITEMS_PER_BAND);
        expect(items.payloadBytes).toBeLessThan(full.payloadBytes);
        [full, narrow, withoutItems, items].forEach((sample) => {
          if (sample.wireBytes !== null) {
            expect(sample.payloadBytes).toBe(sample.wireBytes);
          }
        });
      },
      CASE_TIMEOUT_MS
    );
  });
}

module.exports = { registerChecklistPayloadTests };
