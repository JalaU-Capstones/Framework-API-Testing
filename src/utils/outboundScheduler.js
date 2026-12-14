const fs = require('node:fs');
const path = require('node:path');
const { rateLimitBackoffMs } = require('./rateLimitCooldown');
const {
  isLiveConfiguration,
  readState,
  stateDirectory,
} = require('./schedulerState');

const BUDGETS = Object.freeze({
  checklist: 8,
  card: 10,
  board: 12,
  labels: 8,
  combined: 38,
});
const MAX_DELAY_MS = 60000;

const wait = (ms) =>
  new Promise((resolve) => setTimeout(resolve, Math.min(ms, 2147483647)));

function categoryFromUrl(url = '') {
  if (/\/checklists?|\bcheckItems?\b/i.test(url)) return 'checklist';
  if (/\/cards?\b/i.test(url)) return 'card';
  if (/\/boards?\b/i.test(url)) return 'board';
  if (/\/labels?\b/i.test(url)) return 'labels';
  return 'combined';
}

function parseDelay(value, name) {
  if (!/^\d+$/.test(String(value)) || Number(value) > MAX_DELAY_MS) {
    throw new TypeError(`${name} must be an integer between 0 and 60000`);
  }
  return Number(value);
}

function cliDelay() {
  const argument = process.argv.find((item) => item.startsWith('--delay-ms'));
  if (argument === undefined) return undefined;
  if (argument === '--delay-ms')
    return parseDelay(
      process.argv[process.argv.indexOf(argument) + 1],
      '--delay-ms'
    );
  if (!argument.startsWith('--delay-ms=')) return parseDelay('', '--delay-ms');
  return parseDelay(argument.slice('--delay-ms='.length), '--delay-ms');
}

function resolveDelay({ live = false } = {}) {
  const cli = cliDelay();
  if (cli !== undefined) {
    if (live && cli === 0)
      throw new TypeError('Live Trello requests reject 0 ms delay');
    return cli;
  }
  if (process.env.TEST_STEP_DELAY_MS !== undefined) {
    const env = parseDelay(
      process.env.TEST_STEP_DELAY_MS,
      'TEST_STEP_DELAY_MS'
    );
    if (live && env === 0)
      throw new TypeError('Live Trello requests reject 0 ms delay');
    return env;
  }
  if (live) return 1000;
  return 0;
}

function acquireLock(directory) {
  fs.mkdirSync(directory, { recursive: true });
  const lock = path.join(directory, 'lock');
  try {
    fs.mkdirSync(lock);
    return () => fs.rmSync(lock, { recursive: true, force: true });
  } catch (error) {
    if (error.code !== 'EEXIST') throw error;
    return null;
  }
}

async function schedule(config = {}) {
  const live = isLiveConfiguration();
  const category =
    process.env.TEST_REQUEST_MODULE === 'board'
      ? 'board'
      : categoryFromUrl(config.url);
  const budgetNames =
    category === 'combined' ? Object.keys(BUDGETS) : [category, 'combined'];
  const delay = resolveDelay({ live });
  if (!live) return { category, delay };
  const directory = stateDirectory();
  fs.mkdirSync(directory, { recursive: true });
  const stateFile = path.join(directory, 'state.json');

  let scheduled = false;
  while (!scheduled) {
    let pauseMs = 0;
    const release = acquireLock(directory);
    if (release) {
      try {
        const now = Date.now();
        const state = readState(stateFile, now);
        pauseMs = Math.max(0, (state.cooldownUntil || 0) - now);
        const limits = { ...BUDGETS, [category]: BUDGETS[category] };
        const oldest = budgetNames
          .map((name) => ({
            name,
            count: (state[name] || []).length,
            limit: limits[name],
          }))
          .filter((item) => item.count >= item.limit)
          .map((item) => 10000 - (now - (state[item.name][0] ?? now)))
          .sort((a, b) => b - a)[0];
        if (pauseMs === 0 && oldest && oldest > 0) {
          pauseMs = oldest + 20;
        }
        if (pauseMs === 0) {
          await wait(delay);
          for (const name of budgetNames) {
            state[name] = [...(state[name] || []), Date.now()];
          }
          fs.writeFileSync(stateFile, JSON.stringify(state));
          fs.writeFileSync(path.join(directory, 'last-headers.json'), '{}');
          scheduled = true;
        }
      } finally {
        release();
      }
      if (!scheduled && pauseMs > 0) await wait(pauseMs);
      continue;
    }
    await wait(5);
  }
  return { category, delay };
}

async function recordRateLimitResponse(status, headers = {}) {
  if (status !== 429 || !isLiveConfiguration()) return;

  const directory = stateDirectory();
  fs.mkdirSync(directory, { recursive: true });
  const stateFile = path.join(directory, 'state.json');
  const cooldownUntil = Date.now() + rateLimitBackoffMs(headers);

  let recorded = false;
  while (!recorded) {
    const release = acquireLock(directory);
    if (!release) {
      await wait(5);
      continue;
    }
    try {
      const state = readState(stateFile);
      state.cooldownUntil = Math.max(state.cooldownUntil || 0, cooldownUntil);
      fs.writeFileSync(stateFile, JSON.stringify(state));
      fs.writeFileSync(
        path.join(directory, 'last-headers.json'),
        JSON.stringify(recordHeaders(headers))
      );
      recorded = true;
    } finally {
      release();
    }
  }
}

function recordHeaders(headers = {}) {
  const sanitized = {};
  for (const [name, value] of Object.entries(headers)) {
    if (/^(x-rate-limit|retry-after)/i.test(name)) sanitized[name] = value;
  }
  return sanitized;
}

module.exports = {
  BUDGETS,
  categoryFromUrl,
  recordRateLimitResponse,
  resolveDelay,
  schedule,
  recordHeaders,
};
