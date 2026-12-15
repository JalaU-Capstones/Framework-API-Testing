require('dotenv').config({ quiet: true });

const mockMode =
  Boolean(process.env.MOCK_URL?.trim()) ||
  (process.env.TRELLO_BASE_URL?.trim() &&
    !process.env.TRELLO_BASE_URL.includes('api.trello.com'));

if (mockMode) {
  process.env.TRELLO_API_KEY = '';
  process.env.TRELLO_TOKEN = '';
  if (process.env.MOCK_URL?.trim()) {
    process.env.TRELLO_BASE_URL = process.env.MOCK_URL.trim();
  }
  module.exports = { mockMode: true };
} else {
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
  module.exports = { mockMode: false };
}
