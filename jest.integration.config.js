// When ALLURE_RESULTS_DIR is set (CI integration jobs), results are also
// written in Allure format; otherwise the plain node environment is used.
const allureResultsDir = process.env.ALLURE_RESULTS_DIR;

module.exports = {
  testEnvironment: allureResultsDir ? 'allure-jest/node' : 'node',
  ...(allureResultsDir && {
    testEnvironmentOptions: { resultsDir: allureResultsDir },
  }),
  verbose: true,
  testMatch: ['<rootDir>/tests/integration/**/*.integration.test.js'],
  testPathIgnorePatterns: ['/node_modules/'],
  setupFiles: ['<rootDir>/tests/integration/requireTrelloCredentials.js'],
  setupFilesAfterEnv: ['<rootDir>/tests/integration/integrationLifecycle.js'],
  collectCoverage: process.env.JEST_INTEGRATION_COVERAGE === '1',
  collectCoverageFrom: [
    'src/api/**/*.js',
    'src/cards/**/*.js',
    'src/config/**/*.js',
    'src/context/**/*.js',
    'src/hooks/**/*.js',
  ],
  coveragePathIgnorePatterns: [
    '/node_modules/',
    '/tests/',
    '/scripts/',
    '/docs/',
    '/reports/',
  ],
  coverageDirectory: 'coverage/integration',
  coverageReporters: ['text', 'json', 'json-summary'],
  globalSetup: '<rootDir>/src/utils/jestLogSetup.js',
  reporters: ['default', '<rootDir>/src/utils/jestLogReporter.js'],
  coverageThreshold: {
    global: {
      statements: 80,
      branches: 50,
      functions: 60,
      lines: 80,
    },
  },
};
