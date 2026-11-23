require('dotenv').config({ quiet: true });

const requiredCredentials = [
  'TRELLO_API_KEY',
  'TRELLO_TOKEN',
  'TRELLO_WORKSPACE_ID',
];
const missingCredentials = requiredCredentials.filter(
  (credential) => !process.env[credential]?.trim()
);

if (missingCredentials.length > 0) {
  throw new Error(
    `Live Trello integration tests require non-empty values for: ${missingCredentials.join(', ')}. Set TRELLO_WORKSPACE_ID to an accessible workspace with a non-empty name.`
  );
}
