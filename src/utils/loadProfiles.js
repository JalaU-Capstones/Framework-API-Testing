const PROFILES = Object.freeze({
  'ramp-up': { rampSteps: [2, 4, 6], requestsPerStep: 8 },
  spike: { rampSteps: [8, 16], requestsPerStep: 16 },
  stress: { rampSteps: [10, 20, 38], requestsPerStep: 38 },
});

function boundedProfile(name) {
  const profile = PROFILES[name];
  if (!profile) throw new TypeError(`Unknown load profile: ${name}`);
  return { name, ...profile };
}

function desiredThroughput(profile, stepIndex) {
  const value = profile.rampSteps[stepIndex];
  return value || profile.rampSteps.at(-1);
}

module.exports = { PROFILES, boundedProfile, desiredThroughput };
