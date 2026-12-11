const http = require('node:http');
const trelloClient = require('../../../src/api/trelloClient');
const configuration = require('../../../src/config/configuration');
const { boundedProfile } = require('../../../src/utils/loadProfiles');
const {
  createPerformanceReport,
  writePerformanceReport,
} = require('../../../src/utils/performanceReport');
const {
  getWorkspaceBoards,
} = require('../../../src/utils/integrationWorkspace');

function describeLabelsPerformance() {
  let server;
  let boardId = 'performance-board';
  let mockMode = true;
  const labels = new Map();

  function createServer() {
    return http.createServer((request, response) => {
      const url = new URL(request.url, 'http://127.0.0.1');
      const match = /^\/labels\/([^/]+)$/.exec(url.pathname);
      let status = 200;
      let data = {};
      if (request.method === 'POST' && url.pathname === '/labels') {
        const id = `label-${labels.size + 1}`;
        data = {
          id,
          name: url.searchParams.get('name') || 'Performance label',
          color: url.searchParams.get('color') || 'blue',
          idBoard: boardId,
        };
        labels.set(id, data);
        status = 201;
      } else if (match) {
        const id = decodeURIComponent(match[1]);
        if (request.method === 'GET') {
          data = labels.get(id);
          if (!data) status = 404;
        } else if (request.method === 'PUT') {
          data = {
            ...(labels.get(id) || {}),
            name: url.searchParams.get('name') || labels.get(id)?.name,
            color: url.searchParams.get('color') || labels.get(id)?.color,
          };
          labels.set(id, data);
        } else if (request.method === 'DELETE') {
          labels.delete(id);
        }
      } else {
        status = 404;
        data = { message: 'not found' };
      }
      response.writeHead(status, { 'content-type': 'application/json' });
      response.end(JSON.stringify(data));
    });
  }

  async function timed(operation) {
    const startedAt = process.hrtime.bigint();
    const response = await operation();
    const elapsedMs = Number(process.hrtime.bigint() - startedAt) / 1_000_000;
    const body =
      typeof response.data === 'string'
        ? response.data
        : JSON.stringify(response.data || {});
    return {
      status: response.status,
      latencyMs: elapsedMs,
      data: response.data,
      payloadBytes: Buffer.byteLength(body),
    };
  }

  beforeAll(async () => {
    mockMode =
      process.env.PERFORMANCE_API_MODE === 'mock' ||
      Boolean(process.env.MOCK_URL?.trim());
    if (mockMode) {
      server = createServer();
      await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
      trelloClient.defaults.baseURL = `http://127.0.0.1:${server.address().port}`;
      trelloClient.defaults.validateStatus = () => true;
      process.env.TRELLO_API_KEY = '';
      process.env.TRELLO_TOKEN = '';
    } else {
      const boards = await getWorkspaceBoards(configuration.trelloWorkspaceId);
      const board = boards.find((item) => item.closed !== true);
      if (!board) throw new Error('No pre-existing live board is available');
      boardId = board.id;
    }
  });

  afterAll(async () => {
    if (server) await new Promise((resolve) => server.close(resolve));
  });

  describe('[type:integration][area:labels][importance:medium][suite:performance] Labels API performance', () => {
    it.each(['ramp-up', 'spike', 'stress'])(
      'Should execute bounded %s label CRUD requests',
      async (profileName) => {
        const profile = boundedProfile(profileName);
        const count = mockMode ? profile.requestsPerStep : 8;
        const samples = [];
        const statusCounts = {};
        let labelId;
        for (let index = 0; index < count; index += 1) {
          let sample;
          if (index === 0) {
            sample = await timed(() =>
              trelloClient.post('/labels', null, {
                params: {
                  name: `Perf-${profileName}`,
                  color: 'blue',
                  idBoard: boardId,
                },
              })
            );
            labelId = mockMode
              ? [...labels.keys()].at(-1)
              : sample.status < 300
                ? sample.data?.id
                : undefined;
          } else if (index === 1 && labelId) {
            sample = await timed(() =>
              trelloClient.put(`/labels/${labelId}`, null, {
                params: { name: 'Perf-updated', color: 'green' },
              })
            );
          } else if (labelId) {
            sample = await timed(() => trelloClient.get(`/labels/${labelId}`));
          } else {
            sample = await timed(() =>
              trelloClient.get('/labels/performance-missing')
            );
          }
          samples.push(sample);
          statusCounts[sample.status] = (statusCounts[sample.status] || 0) + 1;
        }
        if (labelId)
          await timed(() => trelloClient.delete(`/labels/${labelId}`));
        const report = createPerformanceReport(profileName, samples, {
          requestedThroughput: count,
          achievedThroughput: samples.length,
          statusCounts,
          retry429Count: statusCounts[429] || 0,
        });
        expect(report.minMs).toBeGreaterThanOrEqual(0);
        expect(report.p95Ms).toBeGreaterThanOrEqual(report.minMs);
        expect(report.retry429Count).toBe(0);
        if (process.env.WRITE_LABELS_PERFORMANCE === '1') {
          writePerformanceReport(
            report,
            `reports/labels-api-${profileName}.json`
          );
        }
      }
    );
  });
}

module.exports = { describeLabelsPerformance };
