module.exports = {
  testEnvironment: 'node',
  verbose: true,
  testMatch: ['<rootDir>/tests/integration/**/*.integration.test.js'],
  testPathIgnorePatterns: ['/node_modules/'],
  setupFiles: ['<rootDir>/tests/integration/requireTrelloCredentials.js'],
  setupFilesAfterEnv: ['<rootDir>/tests/integration/integrationLifecycle.js'],
  collectCoverage: false,
  globalSetup: '<rootDir>/src/utils/jestLogSetup.js',
  reporters: ['default', '<rootDir>/src/utils/jestLogReporter.js'],
};
