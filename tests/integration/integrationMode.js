function integrationMode() {
  const mockMode =
    Boolean(process.env.MOCK_URL?.trim()) ||
    process.env.PERFORMANCE_API_MODE === 'mock';
  return {
    mockMode,
    describe: mockMode ? global.describe.skip : global.describe,
  };
}

module.exports = integrationMode;
