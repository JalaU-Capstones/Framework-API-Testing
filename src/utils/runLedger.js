const fs = require('node:fs');
const path = require('node:path');

// Append-only record of every resource created during one execution. Jest
// workers append from separate processes; the runner reads it after Jest exits
// to verify that nothing it lists still exists. It is never used to delete.
const ledgerPath = () => process.env.TEST_RUN_LEDGER_FILE || null;

function startLedger(filePath) {
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  fs.writeFileSync(filePath, '');
}

function recordCreated(type, id, name) {
  const filePath = ledgerPath();
  if (!filePath || typeof id !== 'string' || !id) {
    return false;
  }
  const entry = { event: 'created', type, id, name: name ?? null };
  fs.appendFileSync(filePath, `${JSON.stringify(entry)}\n`, 'utf8');
  return true;
}

function readLedger(filePath) {
  if (!fs.existsSync(filePath)) {
    throw new Error(`Run ledger not found: ${filePath}`);
  }
  return fs
    .readFileSync(filePath, 'utf8')
    .split(/\r?\n/)
    .filter(Boolean)
    .map((line, index) => {
      try {
        const entry = JSON.parse(line);
        if (
          entry.event !== 'created' ||
          typeof entry.type !== 'string' ||
          typeof entry.id !== 'string'
        ) {
          throw new TypeError('unexpected shape');
        }
        return entry;
      } catch (error) {
        throw new SyntaxError(`Invalid ledger entry at line ${index + 1}`, {
          cause: error,
        });
      }
    });
}

module.exports = { readLedger, recordCreated, startLedger };
