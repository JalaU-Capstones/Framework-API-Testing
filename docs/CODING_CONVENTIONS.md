# Coding Conventions

These conventions apply to new and modified source, tests, documentation, and
commit messages in this repository.

## File names

- Use camelCase for JavaScript filenames, such as `trelloClient.js`,
  `boardHooks.js`, and `hooks.test.js`.
- Keep compound test extensions in the form `name.test.js`.
- Use descriptive names that identify the responsibility of the file.
- Keep each resource's unit tests in one file under its resource directory:
  `tests/cards/cards.test.js`, `tests/boards/boards.test.js`, and equivalent
  paths for other resources.
- Group the resource's `GET`, `POST`, `PUT`, and `DELETE` cases in that file
  using method-level `describe` blocks. Do not create a separate test file for
  each HTTP verb.
- When a resource has live integration tests, keep those separate from unit
  tests under `tests/integration/<resource>/<resource>.integration.test.js`.
  Group all HTTP methods for that resource in the one integration file.
- Shared framework suites such as `tests/hooks/hooks.test.js` and
  `tests/utils/logger.test.js` are not resource suites.
- The test-structure check is part of `pnpm lint` and CI. Add resource suites
  using these paths so the check can enforce the one-file rule.

## File size limits

Keep files within these enforced physical line limits:

| Path                                          | Maximum lines |
| --------------------------------------------- | ------------: |
| `src/`                                        |           200 |
| `tests/`                                      |           250 |
| Top-level `config/`, `utils/`, and `scripts/` |           150 |

Blank lines and comments count toward the limit. Run `pnpm check:lines` or
`make check-lines` locally; GitLab CI runs the same check. Do not bypass the
gate by moving an oversized file outside its intended directory.
Files nested under `src/`, including `src/config/` and `src/utils/`, use the
`src/` limit.

When a file approaches its limit, separate cohesive responsibilities into
focused modules and keep related tests together. Preserve the public API,
extract shared behavior rather than duplicating it, and update imports and
focused tests in the same change. Do not split resource test files by HTTP
verb; retain the one-file-per-resource convention and group methods with
`describe` blocks.

## Identifiers

- Use camelCase for variables, parameters, and functions.
- Name functions with a descriptive verb first, such as
  `createTestBoard` or `cleanupCards`.
- Use PascalCase for class names.
- Use UPPER_SNAKE_CASE for module-level constants that represent fixed values.
  Local variables remain camelCase even when declared with `const`.
- Do not use snake_case or PascalCase for ordinary variables or functions.

## Logging and errors

- Do not use direct `console` calls in application or hook code.
- Use the structured logger in `src/utils/logger.js`.
- Reject invalid input with a descriptive error before making a request.
- Log a structured failure and rethrow operational errors. Do not silently
  substitute success-shaped values.

## Test descriptions

Use this format for Jest test case descriptions:

```text
Should [expected behavior] when [condition]
```

Examples:

```text
Should create a board when a valid board name is provided
Should reject an empty board identifier when board lists are requested
```

Unit tests should mock `src/api/trelloClient.js` and run without network access.
`pnpm test` and `pnpm test:coverage` must remain safe without Trello secrets.
Run live suites explicitly with `pnpm test:integration`; use temporary test
resources only in authorized integration environments and clean them up through
shared hooks. Live runs require an accessible configured workspace with a
non-empty name; use the reserved test board prefixes and never clean resources
outside that workspace. See [`TESTING_STRATEGY.md`](TESTING_STRATEGY.md) for the full
test and pipeline policy.

Use the tags in
[`TEST_ORGANIZATION_AND_NAMING_CONVENTIONS.md`](TEST_ORGANIZATION_AND_NAMING_CONVENTIONS.md)
to classify test suites, and follow
[`TEST_EXECUTION_GUIDE.md`](TEST_EXECUTION_GUIDE.md) for filtered runs.

## Plain text requirement

Source comments, documentation, examples, and commit messages must be
professional plain text. Emojis, Unicode pictographs, decorative Unicode
symbols, and generative AI symbols are prohibited. Use ASCII punctuation and
plain Markdown constructs.

## Formatting and checks

- Run `pnpm format` and `pnpm format:check`.
- Run `pnpm lint`, `pnpm check:lines`, and `pnpm test:coverage`.
- Run `make check` before requesting review.
