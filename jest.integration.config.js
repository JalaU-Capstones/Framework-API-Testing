module.exports = {
  testEnvironment: 'node',
  verbose: true,
  testMatch: ['<rootDir>/tests/integration/**/*.integration.test.js'],
  testPathIgnorePatterns: ['/node_modules/'],
  setupFiles: ['<rootDir>/tests/integration/requireTrelloCredentials.js'],
  collectCoverage: false,
  globalSetup: '<rootDir>/src/utils/jestLogSetup.js',
  reporters: ['default', '<rootDir>/src/utils/jestLogReporter.js'],
};
