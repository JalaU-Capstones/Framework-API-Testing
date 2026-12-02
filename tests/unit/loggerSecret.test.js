const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const {
  appendLogEntry,
  createTestLogEntry,
  logTestEvent,
} = require('../../src/utils/logger');

const FAKE_KEY = 'fake-api-key-0001';
const FAKE_TOKEN = 'fake-token-0002';
const original = {
  key: process.env.TRELLO_API_KEY,
  token: process.env.TRELLO_TOKEN,
};
let directory;

const restore = (name, value) =>
  value === undefined ? delete process.env[name] : (process.env[name] = value);

beforeEach(() => {
  process.env.TRELLO_API_KEY = FAKE_KEY;
  process.env.TRELLO_TOKEN = FAKE_TOKEN;
  directory = fs.mkdtempSync(path.join(os.tmpdir(), 'logger-secrets-'));
});

afterEach(() => {
  restore('TRELLO_API_KEY', original.key);
  restore('TRELLO_TOKEN', original.token);
  jest.restoreAllMocks();
  fs.rmSync(directory, { recursive: true, force: true });
});

describe('[type:unit][area:logging][importance:high][suite:regression] Logger secret handling', () => {
  it.each([
    [
      'a credential-bearing URL',
      `GET /cards?key=${FAKE_KEY}&token=${FAKE_TOKEN}`,
    ],
    ['a bare secret in a message', `failed with ${FAKE_KEY} and ${FAKE_TOKEN}`],
    ['an authorization scheme', 'Authorization: Bearer abc.def-ghi'],
  ])(
    'Should not write secrets to the console or the file when details hold %s',
    (message) => {
      const consoleInfo = jest
        .spyOn(console, 'info')
        .mockImplementation(() => {});
      const file = path.join(directory, 'run.jsonl');
      const entry = logTestEvent({
        event: 'request.failed',
        details: { message, nested: { note: `${message} Ñandú` } },
      });

      appendLogEntry(entry, file);

      const written = fs.readFileSync(file, 'utf8');
      const printed = consoleInfo.mock.calls[0][0];
      for (const text of [written, printed]) {
        expect(text).not.toMatch(
          new RegExp(`${FAKE_KEY}|${FAKE_TOKEN}|abc\\.def-ghi`)
        );
      }
      expect(written).toContain('Ñandú');
    }
  );

  it('Should redact request containers when details hold headers, params and data', () => {
    const entry = createTestLogEntry({
      event: 'request.failed',
      details: {
        headers: { cookie: 'session=abc' },
        params: { key: FAKE_KEY },
        data: { name: 'private' },
        status: 401,
      },
    });

    expect(entry.details).toEqual({
      headers: '[REDACTED]',
      params: '[REDACTED]',
      data: '[REDACTED]',
      status: 401,
    });
  });
});
