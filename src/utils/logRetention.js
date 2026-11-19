const fs = require('node:fs');
const path = require('node:path');
const { readLogEntries } = require('./logReport');

function removeCompletedRun(logPath, reportDirectory) {
  const runId = path.basename(logPath, '.jsonl');
  fs.unlinkSync(logPath);
  ['.json', '.md'].forEach((extension) => {
    const reportPath = path.join(reportDirectory, `${runId}${extension}`);
    if (fs.existsSync(reportPath)) {
      fs.unlinkSync(reportPath);
    }
  });
}

function cleanRetainedRuns(logDirectory, reportDirectory, options) {
  const { maxAgeDays, maxRuns, now = Date.now() } = options;
  if (
    !Number.isInteger(maxAgeDays) ||
    maxAgeDays < 0 ||
    !Number.isInteger(maxRuns) ||
    maxRuns < 0
  ) {
    throw new TypeError('Retention limits must be non-negative integers');
  }

  if (!fs.existsSync(logDirectory)) {
    return [];
  }

  const completedRuns = fs
    .readdirSync(logDirectory)
    .filter((name) => name.endsWith('.jsonl'))
    .map((name) => {
      const logPath = path.join(logDirectory, name);
      const entries = readLogEntries(logPath);
      const completed = entries.some(
        (entry) => entry.event === 'run.completed'
      );
      return completed
        ? { logPath, modifiedAt: fs.statSync(logPath).mtimeMs }
        : null;
    })
    .filter(Boolean)
    .sort((left, right) => right.modifiedAt - left.modifiedAt);
  const maxAgeMs = maxAgeDays * 24 * 60 * 60 * 1000;
  const removed = [];

  completedRuns.forEach((run, index) => {
    if (now - run.modifiedAt > maxAgeMs || index >= maxRuns) {
      removeCompletedRun(run.logPath, reportDirectory);
      removed.push(path.basename(run.logPath, '.jsonl'));
    }
  });
  return removed;
}

module.exports = { cleanRetainedRuns };
