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
const { createExample } = require('./postmanResponseExample');

const MAX_RESPONSE_SIZE = 2 * 1024 * 1024;
const REQUEST_DELAY_MS = 1000;
function responseHeaders(headers) {
  return headers.all().map(({ key, value }) => [key, value]);
}

function upsertHeader(headers, key, value) {
  const existing = headers.find(
    (header) => String(header.key).toLowerCase() === key.toLowerCase()
  );
  if (existing) {
    existing.value = String(value);
  } else {
    headers.push({ key, value: String(value), type: 'text' });
  }
}

function captureResponse(item, response, secrets) {
  const body = response.stream.toString();
  if (Buffer.byteLength(body, 'utf8') > MAX_RESPONSE_SIZE) {
    throw new Error('Captured response exceeds the 2 MiB size limit.');
  }
  const example = createExample(
    item,
    {
      status: response.code,
      statusText: response.status,
      headers: responseHeaders(response.headers),
      body,
    },
    secrets
  );
  const headers = [
    { key: 'x-mock-response-name', value: example.name },
    { key: 'x-mock-response-code', value: response.code },
  ];
  item.request.header ||= [];
  example.originalRequest.header ||= [];
  for (const { key, value } of headers) {
    upsertHeader(item.request.header, key, value);
    upsertHeader(example.originalRequest.header, key, value);
  }
  const existing = Array.isArray(item.response) ? item.response : [];
  item.response = existing.filter(
    (entry) => entry.name !== example.name && entry.name !== 'Mock example'
  );
  item.response.push(example);
}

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
  const queues = buildItemQueues(items);
  const secrets = [env.TRELLO_API_KEY, env.TRELLO_TOKEN];
  let capturedCount = 0;
  let captureError = false;
  const summary = await runNewman(
    collection,
    buildEnvironment(env, variables),
    (error, args) => {
      if (!args?.cursor?.ref || !args.item) {
        return;
      }
      const method = args.request?.method || args.item.request?.method;
      const queue = queues.get(requestKey(args.item.name, method));
      const item = queue?.shift();
      if (!item) {
        return;
      }
      if (error || !args.response) {
        captureError = true;
        return;
      }
      try {
        captureResponse(item, args.response, secrets);
        capturedCount += 1;
      } catch {
        captureError = true;
      }
    }
  );

  validateCleanup(summary);
  if (captureError || capturedCount !== items.length) {
    throw new Error(
      `Captured ${capturedCount} of ${items.length} collection responses; examples were not saved.`
    );
  }
  return { capturedCount };
}

module.exports = { captureCollectionResponses };
