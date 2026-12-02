module.exports = {
  testEnvironment: 'node',
  verbose: true,
  testMatch: ['<rootDir>/tests/integration/**/*.integration.test.js'],
  testPathIgnorePatterns: ['/node_modules/'],
  setupFiles: ['<rootDir>/tests/integration/requireTrelloCredentials.js'],
  setupFilesAfterEnv: ['<rootDir>/tests/integration/integrationLifecycle.js'],
  collectCoverage: process.env.JEST_INTEGRATION_COVERAGE === '1',
  collectCoverageFrom: ['src/**/*.js'],
  coverageDirectory: 'coverage/integration',
  coverageReporters: ['text', 'json', 'json-summary'],
  globalSetup: '<rootDir>/src/utils/jestLogSetup.js',
  reporters: ['default', '<rootDir>/src/utils/jestLogReporter.js'],
};
