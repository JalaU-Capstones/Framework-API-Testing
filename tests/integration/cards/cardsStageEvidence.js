/**
 * Explicit stage evidence for a performance profile, so a live run capped at
 * a fixed number of requests is not presented as the full ramp-up/spike/stress
 * profile it is named after.
 */
function buildStageEvidence({
  profileName,
  requestedRequests,
  achievedRequests,
  mockMode,
  liveCap = 8,
}) {
  const executedCap = mockMode ? requestedRequests : liveCap;
  return {
    profile: profileName,
    mode: mockMode ? 'mock' : 'live',
    requestedRequests,
    plannedRequests: Math.min(requestedRequests, executedCap),
    achievedRequests,
    capApplied: !mockMode && requestedRequests > liveCap,
    liveCap: mockMode ? null : liveCap,
  };
}

module.exports = { buildStageEvidence };
