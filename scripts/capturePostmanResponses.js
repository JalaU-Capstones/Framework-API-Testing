const fs = require('node:fs');
const path = require('node:path');
const dotenv = require('dotenv');
const { validateCaptureEnvironment } = require('./postmanCaptureUtils');
const { captureCollectionResponses } = require('./postmanCollectionRunner');

const projectRoot = path.resolve(__dirname, '..');
const defaultCollectionPath = path.join(
  projectRoot,
  'collections/trello-api-sqe3-group2.postman_collection.json'
);

async function main(args) {
  if (!args.includes('--live')) {
    process.stdout.write(
      'No requests sent. Use --live to execute the collection and capture its responses.\n'
    );
    return;
  }

  dotenv.config({ path: path.join(projectRoot, '.env'), quiet: true });
  validateCaptureEnvironment(process.env);
  const collectionPath = path.resolve(
    args.find((argument) => !argument.startsWith('--')) || defaultCollectionPath
  );
  const collection = JSON.parse(fs.readFileSync(collectionPath, 'utf8'));
  const { capturedCount } = await captureCollectionResponses(
    collection,
    process.env
  );

  fs.writeFileSync(collectionPath, `${JSON.stringify(collection, null, 2)}\n`);
  process.stdout.write(
    `Captured and saved ${capturedCount} sanitized Postman response example(s).\n`
  );
}

if (require.main === module) {
  main(process.argv.slice(2)).catch((error) => {
    process.stderr.write(`${error.message}\n`);
    process.exitCode = 1;
  });
}
