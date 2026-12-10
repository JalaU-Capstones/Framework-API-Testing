const states = new Map();

function registerCase(caseId, { prerequisites = [], safe = false } = {}) {
  states.set(caseId, {
    prerequisites,
    safe,
    status: 'pending',
    diagnostic: null,
  });
}

function failCase(caseId, diagnostic = '') {
  const state = states.get(caseId);
  if (state) {
    state.status = 'failed';
    state.diagnostic = diagnostic;
  }
  return state;
}

function resolveCase(caseId) {
  const state = states.get(caseId);
  if (!state) throw new Error(`Unknown test case: ${caseId}`);
  for (const prerequisite of state.prerequisites) {
    const prerequisiteState = states.get(prerequisite);
    if (prerequisiteState?.status === 'failed') {
      state.status = 'blocked';
      state.diagnostic = `Failed prerequisite ${prerequisite}: ${prerequisiteState.diagnostic}`;
      return state;
    }
  }
  if (state.status === 'blocked') return state;
  state.status = 'ready';
  return state;
}

function resetDependencyStates() {
  states.clear();
}

module.exports = { registerCase, failCase, resolveCase, resetDependencyStates };
