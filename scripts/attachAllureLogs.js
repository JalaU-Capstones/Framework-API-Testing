const fs = require('node:fs');
const path = require('node:path');
const { sanitizeLogValue } = require('../src/utils/logSanitizer');

function latestJsonl(directory) {
  if (!fs.existsSync(directory)) return null;
  const files = fs
    .readdirSync(directory)
    .filter((name) => name.endsWith('.jsonl'));
  if (files.length === 0) return null;
  files.sort();
  return path.join(directory, files.at(-1));
}

function attachAllureLogs(resultsDirectory, logDirectory = 'reports/logs') {
  const absoluteResults = path.resolve(resultsDirectory);
  const logFile = latestJsonl(path.resolve(logDirectory));
  if (!logFile || !fs.existsSync(absoluteResults)) return 0;
  const entries = fs
    .readFileSync(logFile, 'utf8')
    .split(/\r?\n/)
    .filter(Boolean)
    .map((line) => sanitizeLogValue(JSON.parse(line)));
  let attached = 0;
  fs.readdirSync(absoluteResults)
    .filter((name) => name.endsWith('-result.json'))
    .forEach((name) => {
      const file = path.join(absoluteResults, name);
      const result = JSON.parse(fs.readFileSync(file, 'utf8'));
      const title = `${result.fullName || ''} ${result.name || ''}`;
      const relevant = entries.filter(
        (entry) =>
          title.includes(entry.testCaseId) || entry.testCaseId === 'jest'
      );
      if (relevant.length === 0) return;
      const attachmentName = `${path.parse(name).name}-sanitized-log.txt`;
      fs.writeFileSync(
        path.join(absoluteResults, attachmentName),
        relevant.map((entry) => JSON.stringify(entry)).join('\n')
      );
      result.attachments = [
        ...(result.attachments || []),
        {
          name: 'Sanitized per-test execution log',
          source: attachmentName,
          type: 'text/plain',
        },
      ];
      fs.writeFileSync(file, JSON.stringify(result));
      attached += 1;
    });
  return attached;
}

module.exports = { attachAllureLogs };
