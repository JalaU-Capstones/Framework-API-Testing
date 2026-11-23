# Framework Hooks Guide

## Purpose

The hooks in `src/hooks/` provide shared, asynchronous lifecycle operations for
Trello test resources. They use the configured `trelloClient`, the structured
logger, and payload factories. Hooks return response data and rethrow failures
after structured logging.

## Available hooks

| Resource   | Create                                                    | Lookup                   | Delete                             | Cleanup                           |
| ---------- | --------------------------------------------------------- | ------------------------ | ---------------------------------- | --------------------------------- |
| Boards     | `createTestBoard({ name, description, defaultLists })`    | Not provided             | `deleteTestBoard(boardId)`         | `cleanupBoards(boardIds)`         |
| Lists      | `createTestList({ boardId, name })`                       | `getBoardLists(boardId)` | Not provided                       | Not provided                      |
| Cards      | `createTestCard({ name, listId, description, idLabels })` | Not provided             | `deleteTestCard(cardId)`           | `cleanupCards(cardIds)`           |
| Checklists | `createTestChecklist({ name, cardId })`                   | Not provided             | `deleteTestChecklist(checklistId)` | `cleanupChecklists(checklistIds)` |
| Labels     | `createTestLabel({ name, boardId, color })`               | Not provided             | `deleteTestLabel(labelId)`         | `cleanupLabels(labelIds)`         |

Optional resource ID arrays may include `null` or `undefined`; these entries
are ignored. Duplicate IDs are processed once. Invalid non-empty identifiers
are rejected. Cleanup attempts every resource and rejects with an
`AggregateError` if one or more deletions fail. Deletes are safe to repeat for
already-removed resources and retry transient network/socket errors a bounded
number of times.

## Live integration example

This example creates live Trello resources. Keep it in
`tests/integration/boards/boards.integration.test.js` and run it only with
`pnpm test:integration` after configuring non-empty credentials and an
accessible `TRELLO_WORKSPACE_ID` whose workspace has a non-empty name.

```js
const {
  cleanupBoards,
  createTestBoard,
  createTestList,
} = require('../../src/hooks');

let boardId;

afterAll(async () => {
  await cleanupBoards([boardId]);
});

it('Should create a list when a board exists', async () => {
  const board = await createTestBoard({ name: 'Temporary API test board' });
  boardId = board.id;

  const list = await createTestList({
    boardId,
    name: 'Temporary API test list',
  });

  expect(list.idBoard).toBe(boardId);
});
```

## Testing hooks

Mock `src/api/trelloClient.js` in Jest unit tests. Verify request paths,
payloads, validation, structured logging, and cleanup behavior without making
network requests. Live integration tests require authorized disposable test
resources and must use environment variables rather than committed secrets.
The integration runner preserves pre-existing boards and limits final cleanup
to newly created `SQE3 BRD-`, `SQE3 DDT-`, or `SQE3 TEST-` boards in the
configured workspace.

Keep all resource operations in one test file per test type. Group `GET`,
`POST`, `PUT`, and `DELETE` cases with method-level `describe` blocks; do not
split them into verb-specific files. See
[`TESTING_STRATEGY.md`](TESTING_STRATEGY.md) for the offline and live test
commands, pipeline requirements, and rate-limit guidance.

Test files must stay within the 250-line limit. Run `pnpm check:lines` or
`make check-lines` to verify file sizes. If a suite grows, extract reusable
fixtures and helpers while retaining a single test file per resource and test
type.
