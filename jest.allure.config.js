const base = require('./jest.config');
module.exports = {
  ...base,
  collectCoverage: false,
  reporters: ['default'],
  testEnvironment: 'allure-jest/node',
  testEnvironmentOptions: {
    resultsDir: 'allure-results',
    links: {},
  },
};
