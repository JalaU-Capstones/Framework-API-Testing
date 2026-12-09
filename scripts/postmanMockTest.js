const fs = require('node:fs');
const path = require('node:path');
const dotenv = require('dotenv');
const newman = require('newman');
const { configureMockCollection } = require('./postmanMockAssertions');
const { addHeaderToRequests } = require('./postmanMockCollection');
const { createExampleMockServer } = require('./postmanMockServer');

const projectRoot = path.resolve(__dirname, '..');
const collectionPath = path.join(
  projectRoot,
  'collections/trello-api-sqe3-group2.postman_collection.json'
);
const HOSTED_MOCK_REQUEST_DELAY_MS = 1000;

function mockEnvironment(baseUrl) {
  const values = {
    baseUrl,
    apiKey: 'mock-key',
    apiToken: 'mock-token',
    key: 'mock-key',
    token: 'mock-token',
    TRELLO_API_KEY: 'mock-key',
    TRELLO_TOKEN: 'mock-token',
    TRELLO_WORKSPACE_ID: 'mock-workspace',
    workspaceId: 'mock-workspace',
    idOrganization: 'mock-workspace',
    MOCK_MODE: 'true',
  };
  if (process.env.POSTMAN_MOCK_API_KEY) {
    values.POSTMAN_MOCK_API_KEY = process.env.POSTMAN_MOCK_API_KEY;
  }
  return {
    name: 'Local Postman mock test',
    values: Object.entries(values).map(([key, value]) => ({
      key,
      value,
      type: /key|token/i.test(key) ? 'secret' : 'default',
    })),
  };
}

function runNewman(collection, environment) {
  return new Promise((resolve, reject) => {
    const runner = newman.run(
      {
        collection,
        environment,
        reporters: [],
        silent: true,
        delayRequest: process.env.MOCK_URL ? HOSTED_MOCK_REQUEST_DELAY_MS : 0,
        timeout: 600000,
        timeoutRequest: 15000,
        timeoutScript: 30000,
        abortOnError: false,
        abortOnFailure: false,
      },
      (error, summary) => {
        if (error || !summary?.run) {
          reject(new Error('Newman mock execution did not complete.'));
          return;
        }
        resolve(summary);
      }
    );
    runner.on('console', () => {});
  });
}

async function main() {
  dotenv.config({ path: path.join(projectRoot, '.env'), quiet: true });
  const collection = JSON.parse(fs.readFileSync(collectionPath, 'utf8'));
  const externalUrl = process.env.MOCK_URL;
  const server = externalUrl ? null : createExampleMockServer(collection);
  let baseUrl = externalUrl;
  if (server) {
    await new Promise((resolve, reject) => {
      server.once('error', reject);
      server.listen(0, '127.0.0.1', resolve);
    });
    baseUrl = `http://127.0.0.1:${server.address().port}`;
  }
  try {
    const testCollection = configureMockCollection(
      JSON.parse(JSON.stringify(collection)),
      baseUrl
    );
    if (process.env.POSTMAN_MOCK_API_KEY) {
      addHeaderToRequests(
        testCollection,
        'x-api-key',
        process.env.POSTMAN_MOCK_API_KEY
      );
    }
    const summary = await runNewman(testCollection, mockEnvironment(baseUrl));
    const run = summary.run;
    const failures = run.failures?.length || 0;
    const requests = run.stats?.requests?.total || 0;
    const assertions = run.stats?.assertions?.total || 0;
    const failedAssertions = run.stats?.assertions?.failed || 0;
    process.stdout.write(
      `Mock URL: ${baseUrl}\nNewman: ${requests} requests, ${assertions} assertions, ${failures} failures (${failedAssertions} failed assertions).\n`
    );
    if (process.env.MOCK_DEBUG === 'true') {
      for (const execution of run.executions || []) {
        if (execution.skipped) {
          process.stderr.write(
            `Skipped: ${execution.item?.name || 'Unknown request'}\n`
          );
        }
      }
      for (const failure of run.failures || []) {
        process.stderr.write(
          `${failure.source?.name || 'Request'}: ${failure.error?.test || failure.at || 'failed'}\n`
        );
      }
    }
    if (failures > 0) {
      process.exitCode = 1;
    }
  } finally {
    if (server?.listening) {
      server.closeAllConnections();
      await new Promise((resolve, reject) =>
        server.close((error) => (error ? reject(error) : resolve()))
      );
    }
  }
}

if (require.main === module) {
  main().catch((error) => {
    process.stderr.write(`${error.message}\n`);
    process.exitCode = 1;
  });
}
