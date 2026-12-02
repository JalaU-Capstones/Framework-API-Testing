# Test Organization and Naming Conventions

This guide documents the structure and names already used by the framework.
The canonical test tags are part of Jest suite descriptions, so Jest's
`--testNamePattern` can filter tests without changing assertions or test setup.
See [Test Execution Guide](TEST_EXECUTION_GUIDE.md) for runnable commands.

## Framework layers and test areas

Keep implementation in its existing architectural layer:

| Area tag     | Existing code and tests                                                 |
| ------------ | ----------------------------------------------------------------------- |
| `api`        | Shared transport in `src/api/`; shared retry and API-client smoke tests |
| `boards`     | Board hooks and `tests/boards/`, `tests/integration/boards/`            |
| `cards`      | Card service/hooks and `tests/cards/`, `tests/integration/cards/`       |
| `checklists` | Checklist hooks and matching unit/integration suites                    |
| `config`     | `src/config/` and workspace preflight/isolation tests                   |
| `context`    | `src/context/` and test-context suites                                  |
| `datasets`   | `src/utils/datasets/` and factory, loader, schema, and payload tests    |
| `hooks`      | Shared resource hooks and hook suites                                   |
| `labels`     | Label hooks and matching unit/integration suites                        |
| `lifecycle`  | Shared lifecycle operations and lifecycle suites                        |
| `logging`    | Logger, persistent logging, reports, and related tests                  |
| `singleton`  | Request-manager and context singleton suites                            |
| `smoke`      | Offline client smoke tests in `tests/smoke.test.js`                     |
| `utils`      | Shared utilities that do not fit a more specific area above             |

Use the closest area for each suite. Integration tests use the same resource
area as their unit counterparts and remain under `tests/integration/`.
`src/` contains framework modules, `scripts/` contains repository tooling, and
neither directory is a test area by itself.

## File naming and placement

- Source modules use camelCase `*.js` names under their architectural
  directories, for example `src/api/trelloClient.js` and
  `src/utils/datasets/datasetLoader.js`.
- Offline tests use `*.test.js` under `tests/`. Resource suites stay in one
  file per resource, such as `tests/boards/boards.test.js`. Shared framework
  suites remain under `tests/hooks/`, `tests/context/`, `tests/lifecycle/`,
  `tests/singleton/`, or `tests/utils/`.
- Live API suites use `*.integration.test.js` under
  `tests/integration/<area>/`, for example
  `tests/integration/cards/cards.integration.test.js`. Keep one integration
  file per resource and group HTTP methods in that file.
- Shared integration support stays under `tests/integration/`. Existing
  helper suffixes include `*Lifecycle.js`, `*Assertions.js`, `*Fixture.js`,
  and `*TestContext.js`; `datasetSuite.js` is the shared dataset suite helper.
- Dataset and fixture data files use descriptive `.json` names. Keep shared
  data builders and normalization logic in `src/utils/datasets/`.
- JavaScript filenames follow the repository's camelCase ESLint rule. Retain
  the compound `.test.js` and `.integration.test.js` suffixes.

## Suite and case descriptions

Use `describe` blocks to name a behavior or resource, then group resource
operations under method-level suites where appropriate. Keep test cases
specific and readable, following the repository format:

```text
Should [expected behavior] when [condition]
```

For example:

```js
describe('[type:unit][area:boards][importance:high][suite:regression] Boards payload fixtures', () => {
  test('Should create a board payload when valid board details are provided', () => {
    // Assertions
  });
});
```

Put metadata tags at the start of suite descriptions. Jest includes parent
`describe` titles in a test's full name, so cases inherit the tags of their
suite. More specific nested suites or individual test descriptions can add
additional `suite` tags. Preserve the behavior, assertions, and test setup
when adding or adjusting tags.

## Tag taxonomy

Use lowercase values and this exact syntax: `[dimension:value]`. Each test
must inherit one `type`, one `area`, and one `importance` tag. Suites may
inherit one or more `suite` tags.

| Dimension    | Valid values                                                                                                                             | Meaning                                                                                                                   |
| ------------ | ---------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------- |
| `type`       | `unit`, `integration`                                                                                                                    | Offline Jest tests or opt-in live API tests                                                                               |
| `area`       | `api`, `boards`, `cards`, `checklists`, `config`, `context`, `datasets`, `hooks`, `labels`, `lifecycle`, `logging`, `singleton`, `utils` | Framework or resource area listed above                                                                                   |
| `importance` | `critical`, `high`, `medium`, `low`                                                                                                      | Execution priority: smoke gate, core resource/framework behavior, supporting data/utilities, or reporting/logging details |
| `suite`      | `smoke`, `regression`, `crud`, `negative`, `boundary`, `e2e`, `lifecycle`, `cleanup`                                                     | Execution purpose or scenario category                                                                                    |

The existing offline smoke suite is `critical`; core resource, API, lifecycle,
context, and configuration suites are `high`; supporting utility and dataset
suites are `medium`; logging/reporting suites are `low`. The live-resource
suites are `high`. The offline suites are tagged `regression`, resource suites
also use `crud` where applicable, and focused nested suites add categories
such as `negative`, `boundary`, `e2e`, `lifecycle`, or `cleanup`.

Filters for multiple values in one dimension are alternatives (OR). Filters
for different dimensions are combined (AND). Exclusions remove any full test
name carrying the excluded tag. The filter runner validates values against
this taxonomy; use `--testNamePattern` directly when a custom Jest expression
is needed.

## Structure and size

Keep resource HTTP methods together rather than splitting them into files.
The enforced physical line limits are 200 lines in `src/`, 250 in `tests/`,
and 150 in top-level `scripts/`, `config/`, and `utils/`. Run
`pnpm check:lines` after editing. `pnpm lint` also checks the one-file-per-
resource structure.

See [Coding Conventions](CODING_CONVENTIONS.md) and
[Testing Strategy](TESTING_STRATEGY.md) for architecture, isolation, and CI
requirements.
