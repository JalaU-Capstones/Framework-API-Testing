const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const dotenv = require('dotenv');
const { configureMockCollection } = require('./postmanMockAssertions');
const { addHeaderToRequests } = require('./postmanMockCollection');
const {
  createMockEnvironment,
  summarizeOutput,
} = require('./postmanCliMockUtils');

const projectRoot = path.resolve(__dirname, '..');
const collectionPath = path.join(
  projectRoot,
  'collections/trello-api-sqe3-group2.postman_collection.json'
);
const REQUEST_DELAY_MS = 1000;

function getMockConfiguration(env) {
  const mockUrl = env.MOCK_URL;
  const apiKey = env.POSTMAN_MOCK_API_KEY;
  if (!mockUrl || !apiKey) {
    throw new Error('MOCK_URL and POSTMAN_MOCK_API_KEY are required.');
  }
  const parsedUrl = new URL(mockUrl);
  if (
    parsedUrl.protocol !== 'https:' ||
    !parsedUrl.hostname.endsWith('.mock.pstmn.io')
  ) {
    throw new Error('MOCK_URL must be an HTTPS Postman Mock Server URL.');
  }
  return { mockUrl, apiKey };
}

function runPostmanCli(mockUrl, apiKey) {
  const collection = JSON.parse(fs.readFileSync(collectionPath, 'utf8'));
  configureMockCollection(collection, mockUrl);
  addHeaderToRequests(collection, 'x-api-key', '{{POSTMAN_MOCK_API_KEY}}');

  const tempDir = fs.mkdtempSync(
    path.join(os.tmpdir(), 'framework-api-postman-cli-')
  );
  const tempCollectionPath = path.join(tempDir, 'collection.json');
  const tempEnvironmentPath = path.join(tempDir, 'environment.json');
  try {
    fs.writeFileSync(tempCollectionPath, JSON.stringify(collection), {
      mode: 0o600,
    });
    fs.writeFileSync(
      tempEnvironmentPath,
      JSON.stringify(createMockEnvironment(mockUrl, apiKey)),
      { mode: 0o600 }
    );
    const result = spawnSync(
      'postman',
      [
        'collection',
        'run',
        tempCollectionPath,
        '--environment',
        tempEnvironmentPath,
        '--delay-request',
        String(REQUEST_DELAY_MS),
        '--timeout',
        '600000',
        '--timeout-request',
        '15000',
        '--timeout-script',
        '30000',
        '--no-report-events',
      ],
      {
        cwd: projectRoot,
        encoding: 'utf8',
        maxBuffer: 10 * 1024 * 1024,
        timeout: 600000,
      }
    );
    const output = summarizeOutput(
      `${result.stdout || ''}${result.stderr || ''}`,
      apiKey,
      result.status
    );
    if (output) {
      process.stdout.write(`${output}\n`);
    }
    if (result.error) {
      throw new Error(`Postman CLI failed to start: ${result.error.message}`);
    }
    if (result.status !== 0) {
      process.exitCode = result.status || 1;
    }
  } finally {
    fs.rmSync(tempDir, { recursive: true, force: true });
  }
}

function main() {
  dotenv.config({ path: path.join(projectRoot, '.env'), quiet: true });
  const { mockUrl, apiKey } = getMockConfiguration(process.env);
  runPostmanCli(mockUrl, apiKey);
}

if (require.main === module) {
  try {
    main();
  } catch (error) {
    process.stderr.write(`${error.message}\n`);
    process.exitCode = 1;
  }
}
