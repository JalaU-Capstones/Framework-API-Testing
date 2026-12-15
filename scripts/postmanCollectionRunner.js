const newman = require('newman');
const {
  buildEnvironment,
  buildItemQueues,
  buildVariableMap,
  getRequestItems,
  requestKey,
  validateCleanup,
  validateCaptureEnvironment,
} = require('./postmanCaptureUtils');
const { captureResponse, findHelperItem } = require('./postmanCaptureResponse');

const REQUEST_DELAY_MS = 1000;
const MOCK_SUPPORT_FOLDER = 'Mock support';

function runNewman(collection, environment, onResponse) {
  return new Promise((resolve, reject) => {
    const runner = newman.run(
      {
        collection: JSON.parse(JSON.stringify(collection)),
        environment,
        reporters: [],
        silent: true,
        delayRequest: REQUEST_DELAY_MS,
        timeout: 600000,
        timeoutRequest: 15000,
        timeoutScript: 30000,
        abortOnError: false,
        abortOnFailure: false,
      },
      (error, summary) => {
        if (error || !summary?.run) {
          reject(
            new Error(
              'Newman execution did not complete; verify fixture cleanup in the configured workspace.'
            )
          );
          return;
        }
        resolve(summary);
      }
    );
    runner.on('console', () => {});
    runner.on('request', (error, args) => onResponse(error, args));
  });
}

async function captureCollectionResponses(collection, env) {
  validateCaptureEnvironment(env);
  const variables = buildVariableMap(collection, env);
  const baseUrl = new URL(variables.baseUrl);
  if (baseUrl.protocol !== 'https:' || baseUrl.hostname !== 'api.trello.com') {
    throw new Error('Live collection capture requires https://api.trello.com.');
  }

  const items = getRequestItems(collection.item);
  const helperItems =
    collection.item.find((item) => item.name === MOCK_SUPPORT_FOLDER)?.item ||
    [];
  const queues = buildItemQueues(items);
  const secrets = [env.TRELLO_API_KEY, env.TRELLO_TOKEN];
  const capturedItems = new Set();
  let captureError = false;
  const liveCollection = JSON.parse(JSON.stringify(collection));
  liveCollection.item = liveCollection.item.filter(
    (item) => item.name !== MOCK_SUPPORT_FOLDER
  );
  const summary = await runNewman(
    liveCollection,
    buildEnvironment(env, variables),
    (error, args) => {
      if (!args?.cursor?.ref || !args.item) {
        return;
      }
      const method = args.request?.method || args.item.request?.method;
      const queue = queues.get(requestKey(args.item.name, method));
      const item =
        queue?.shift() || findHelperItem(args.request, helperItems, variables);
      if (!item) {
        return;
      }
      if (error || !args.response) {
        captureError = true;
        return;
      }
      try {
        captureResponse(item, args.response, secrets, env.TRELLO_WORKSPACE_ID);
        capturedItems.add(item);
      } catch {
        captureError = true;
      }
    }
  );

  validateCleanup(summary);
  if (captureError || capturedItems.size !== items.length) {
    throw new Error(
      `Captured ${capturedItems.size} of ${items.length} collection responses; examples were not saved.`
    );
  }
  const run = summary.run;
  return {
    capturedCount: capturedItems.size,
    requestCount: run.stats?.requests?.total || 0,
    assertionCount: run.stats?.assertions?.total || 0,
    failedAssertionCount: run.stats?.assertions?.failed || 0,
    failureCount: run.failures?.length || 0,
  };
}

module.exports = { captureCollectionResponses };
