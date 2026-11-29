# Test Execution Guide

Tests use Jest descriptions tagged as documented in
[Test Organization and Naming Conventions](TEST_ORGANIZATION_AND_NAMING_CONVENTIONS.md).
The tagged filter runner combines different dimensions with AND and accepts
multiple values for a single dimension as alternatives.

## Default offline unit tests

The default Jest configuration excludes `tests/integration/`. These commands
run offline and do not require Trello credentials:

```sh
pnpm test
pnpm test:coverage
make test
```

Run a tagged selection using the filter runner. If `--type` is omitted, it
defaults to `unit`:

```sh
# All offline tests
pnpm test:filter

# Test type and area
pnpm test:filter -- --type unit --area boards

# One importance level
pnpm test:filter -- --importance critical

# One execution suite
pnpm test:filter -- --suite smoke
pnpm test:filter -- --suite regression
pnpm test:filter -- --suite cleanup

# Area plus suite, or type plus importance
pnpm test:filter -- --area cards --suite crud
pnpm test:filter -- --type unit --importance high

# Multiple areas are alternatives; dimensions are combined
pnpm test:filter -- --area boards,cards --suite regression
```

Equivalent Make targets accept the filter arguments in `FILTER`:

```sh
make test-filter FILTER="--area boards --suite regression"
make test-filter FILTER="--type unit --importance critical"
```

## Opt-in live integration/API tests

Live tests use `jest.integration.config.js` and are excluded from the default
unit run. Use the repository runner so it can check credentials and the
configured workspace, preserve pre-existing test boards, and verify cleanup
of run-created boards:

```sh
pnpm test:integration
make test-integration
```

The live runner requires `TRELLO_API_KEY`, `TRELLO_TOKEN`, and
`TRELLO_WORKSPACE_ID` from the local `.env` or the execution environment. Use
an authorized test workspace only. Do not copy credential values into shell
history, documentation, or commits.

Use the integration filter alias to select live cases. This alias sets
`type:integration` and keeps the preflight and final cleanup verification:

```sh
# All live board API tests
pnpm test:integration:filter -- --area boards

# A resource and CRUD suite
pnpm test:integration:filter -- --area cards --suite crud

# Resource and priority
pnpm test:integration:filter -- --area checklists --importance high

# Negative or boundary cases
pnpm test:integration:filter -- --area labels --suite negative
pnpm test:integration:filter -- --area labels --suite boundary
pnpm test:integration:filter -- --suite e2e
pnpm test:integration:filter -- --suite lifecycle

# Equivalent Make targets
make test-integration-filter FILTER="--area boards --suite crud"
make test-integration-filter FILTER="--area labels --suite negative"
```

To select integration tests through the general filter command, include
`--type integration`:

```sh
pnpm test:filter -- --type integration --area boards --suite regression
```

Do not invoke Jest directly for live execution: doing so skips the runner's
workspace snapshot and final leak check. For offline direct Jest commands, use
the unit config:

```sh
pnpm exec jest --config jest.config.js --runInBand \
  --coverage=false \
  --testNamePattern='(?=.*\[type:unit\])(?=.*\[area:boards\])'
```

The safe direct integration command is the runner with Jest arguments:

```sh
node scripts/runIntegration.js \
  --testNamePattern='(?=.*\[area:boards\])(?=.*\[suite:crud\])'
```

## Combining filters and exclusions

Different dimensions are ANDed. Multiple values in one dimension are ORed.
Exclusion filters may be combined with inclusion filters:

```sh
# Boards, regression, excluding smoke tests
pnpm test:filter -- --area boards --suite regression --exclude-suite smoke

# Unit tests except labels and negative cases
pnpm test:filter -- --type unit --exclude-area labels --exclude-suite negative

# Integration CRUD except boundary cases
pnpm test:integration:filter -- --suite crud --exclude-suite boundary

# Exclude both negative and boundary cases
pnpm test:integration:filter -- --area cards \
  --exclude-suite negative --exclude-suite boundary

# Make equivalents
make test-filter FILTER="--area boards --exclude-suite smoke"
make test-integration-filter FILTER="--area cards --exclude-suite negative"
```

The filter runner also supports comma-separated alternatives, for example
`--area boards,cards` and `--suite negative,boundary`. Filter values are
validated; an unsupported value exits with an error.

## Jest name-pattern filters

For an ad hoc offline selection, `--testNamePattern` can match tags in full
Jest test names. Escape the square brackets because they are regex syntax:

```sh
# Unit tests for a resource area
pnpm exec jest --runInBand \
  --coverage=false \
  --testNamePattern='(?=.*\[type:unit\])(?=.*\[area:boards\])'

# Boards regression tests, except negative cases
pnpm exec jest --runInBand \
  --coverage=false \
  --testNamePattern='(?=.*\[area:boards\])(?=.*\[suite:regression\])(?!.*\[suite:negative\])'
```

Prefer the filter runner for regular use because it validates taxonomy values
and routes integration selections through safe preflight and cleanup.

## Quality checks

```sh
pnpm lint
pnpm check:lines
pnpm format:check
pnpm test:coverage
make check
```

`make check` runs formatting, lint and test-structure validation, line limits,
and offline unit coverage. Live integration tests remain opt-in in local runs
and standard CI pipelines.

## Week 5 unit and integration coverage

The Week 5 baseline on `origin/laboratory5` passed 25 offline suites and 154
tests, but `src/utils/datasets/datasetCase.js` showed 0% unit coverage. This
module drives live dataset cases, so the unit-only percentage cannot describe
its API execution. The coverage workflow keeps the two test types separate and
combines their source counters only after both runs finish.

```sh
pnpm test:coverage
pnpm test:integration:coverage
pnpm coverage:combine
```

The first command is deterministic and offline. The second is an explicitly
opt-in live run: it requires `TRELLO_API_KEY`, `TRELLO_TOKEN`, and
`TRELLO_WORKSPACE_ID` for an authorized test workspace. It uses the safe
integration runner, including its preflight and final cleanup verification.
Do not run it in CI or invoke Jest directly for live coverage. The third
command fails if either coverage input is missing; run both inputs freshly
before combining, rather than reusing a previous live artifact.

| Output                                       | Meaning                                                   |
| -------------------------------------------- | --------------------------------------------------------- |
| `coverage/coverage-summary.json`             | Offline unit coverage                                     |
| `coverage/integration/coverage-summary.json` | Live integration/API coverage                             |
| `coverage/combined/coverage-summary.json`    | Unit, integration, and merged counters in one JSON report |

The combined report counts source statements, branches, functions, and lines;
it does not merge Jest suite totals. Use the generated run logs and reports for
test outcomes and cleanup evidence, and retain those alongside the matching
coverage artifacts when sharing a run. Coverage files and logs are disposable
and ignored by Git. No live result is claimed until an authorized run succeeds.
The Jest run report records test, runtime, and snapshot outcomes at reporter
completion; it does not replace the runner exit code or the separate workspace
cleanup verification. Check all three before claiming a successful live run.
