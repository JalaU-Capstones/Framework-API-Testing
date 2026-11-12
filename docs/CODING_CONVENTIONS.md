# Coding Conventions

These conventions apply to new and modified source, tests, documentation, and
commit messages in this repository.

## File names

- Use camelCase for JavaScript filenames, such as `trelloClient.js`,
  `boardHooks.js`, and `hooks.test.js`.
- Keep compound test extensions in the form `name.test.js`.
- Use descriptive names that identify the responsibility of the file.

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
Use temporary test resources only in authorized integration environments and
clean them up through shared hooks.

## Plain text requirement

Source comments, documentation, examples, and commit messages must be
professional plain text. Emojis, Unicode pictographs, decorative Unicode
symbols, and generative AI symbols are prohibited. Use ASCII punctuation and
plain Markdown constructs.

## Formatting and checks

- Run `pnpm format` and `pnpm format:check`.
- Run `pnpm lint` and `pnpm test:coverage`.
- Run `make check` before requesting review.
