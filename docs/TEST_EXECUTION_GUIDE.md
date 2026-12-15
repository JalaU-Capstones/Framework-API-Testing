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

## Lab 6 integration and isolation contract

The safe runner validates the credentials and exact `TRELLO_WORKSPACE_ID`,
then captures the configured workspace's board inventory before any test
mutation. A failed preflight stops the run. Never run integration files
directly with Jest or point them at a personal/production workspace.

Only resources created and registered by the current test run may be deleted.
The reserved board-name prefixes are `SQE3 BRD-`, `SQE3 DDT-`, and
`SQE3 TEST-`; matching boards already present in the preflight inventory stay
untouched. Resource hooks own cleanup on success and failure, while the
runner's final check verifies registered resources are gone and that every
pre-existing board remains present and unchanged. It does not delete unexpected
resources to make verification pass. Keep the workspace inventory intact.

Critical setup and resource-creation failures must stop dependent operations:
dependent cases must fail with the original actionable prerequisite detail,
not run with missing IDs or be reported as passed. Independent negative cases
may continue when they do not depend on the failed fixture. Cross-suite
fail-fast, broader performance work, and efficiency optimization remain
non-blocking follow-ups; they are not reasons to weaken preflight, cleanup, or
diagnostics.

Avoid cross-test state leakage: mutable fixtures belong to the case that
creates them and must be cleaned in teardown, including when assertions fail.
Shared suite fixtures are allowed only when read-only across cases; reset
mutable context and ownership state between tests. Keep offline unit tests
independent of Trello and credentials.

For merge-request evidence, include the reproducible command and result,
runtime/OS details, non-secret workspace/environment description, measured
request latency in milliseconds (excluding setup and cleanup), and the safe
runner's cleanup/inventory verification. Never include API keys, tokens, or
unredacted secrets.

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

## Live integration jobs in GitLab CI

Live suites never run in merge request pipelines. Pipelines on `main` and
`laboratory#` branches add a manual `integration` stage that calls the same
safe runner as `make test-integration`, so preflight, owned cleanup and final
workspace verification still apply.

| Job                      | Filter after `--type integration`                          |
| ------------------------ | ---------------------------------------------------------- |
| `integration:boards`     | `--area boards`                                            |
| `integration:cards`      | `--area cards`                                             |
| `integration:checklists` | `--area checklists`                                        |
| `integration:labels`     | `--area labels`                                            |
| `integration:custom`     | `FILTER` (default `--area cards --exclude-suite negative`) |

- To run a module, select play next to its job.
- To run any filter, select the name of `integration:custom`, add the
  variable `FILTER` (for example `--area labels --suite e2e`) and select
  **Run job**.
- `resource_group: trello-live` runs one live job at a time to respect the
  shared rate-limit budget. A queued job shows "waiting for resource".
- Jobs need the protected, masked CI/CD variables `TRELLO_API_KEY`,
  `TRELLO_TOKEN` and `TRELLO_WORKSPACE_ID`, and the branch must be protected.
- Each job builds its own Allure report, even when tests fail. Open it from
  **Job artifacts > Browse > public > index.html**. GitLab Pages keeps the
  offline report.
- Do not run a live job while another live run (local, CI or Postman) uses
  the same workspace: the final verification fails when boards outside the
  run are created or deleted.

Pipeline schedules (**Build > Pipeline schedules**) work in two ways:

- Without `SCHEDULE_FILTER`, the schedule runs the standard offline pipeline,
  including the Pages report.
- With `SCHEDULE_FILTER`, it runs only `scheduled_filtered_tests`, for example
  `--suite smoke` (offline) or `--type integration --area labels` (live).

## Delay and filtered runs

Set `TEST_STEP_DELAY_MS` in `.env` for live or mock pacing. The precedence is
`--delay-ms` > `TEST_STEP_DELAY_MS` > the mode default (`1000 ms` live,
`0 ms` offline/mock). Live runs reject missing, negative, zero, or
non-integer delay values.

```sh
pnpm test:integration:filter -- --area labels --delay-ms 1500
pnpm test:integration:filter -- --area cards --suite crud --delay-ms=1000
pnpm test:filter -- --area labels --suite performance --delay-ms 100
make test-integration-filter FILTER="--area labels --delay-ms 1500"
make test-filter FILTER="--area labels --suite performance"
```

## Allure reports and per-test logs

Run offline Allure tests, build the report, and open it locally:

```sh
pnpm test:allure
pnpm report:build
pnpm report:open
make report
make report-open
make report-clean
```

Allure results include sanitized per-test execution-log attachments. The
sanitizer removes credentials and sensitive request values; report logs never
contain API keys, tokens, or raw resource IDs.

## Labels performance profiles

```sh
pnpm test:labels:performance
pnpm test:performance -- --module labels --profile spike
pnpm test:integration:performance
pnpm test:module:integration:performance -- --module cards
pnpm test:module:integration:performance -- --module labels --live --delay-ms 1500
make test-labels-performance
make test-performance MODULE=cards PROFILE=spike
make test-module-integration-performance MODULE=checklists
make test-integration-performance
```

Use generic commands for every module. `test:labels:performance`,
`test-labels-performance`, and `make test-labels-performance` remain
backwards-compatible aliases for `labels`; new automation should use
`test:performance -- --module <name>` or
`test:module:integration:performance -- --module <name>`.

The offline `ramp-up`, `spike`, and `stress` profiles are deterministic and
bounded to the live 38-request/10-second combined ceiling. Reports include
minimum, average, p95, p99, nearest-rank percentile method, sample count,
response payload bytes, requested versus achieved throughput, status counts,
rate-limit headers, and `429` retry counts. Results are written to
`reports/labels-performance-ramp-up.json`,
`reports/labels-performance-spike.json`, and
`reports/labels-performance-stress.json` when performance capture is enabled.

## Laboratory 7 performance and pacing spikes

The Lab 7 performance profiles, safe Trello rate budgets, proposed soft-stop
behavior, and proposed environment/CLI pacing interface are documented in:

- [Trello REST API rate limits (2026)](SPIKE_TRELLO_RATE_LIMITS_2026.md)
- [Jest performance profiles and soft stop](SPIKE_JEST_PERFORMANCE_AND_SOFT_STOP.md)
- [Global pacing via environment and CLI](SPIKE_GLOBAL_PACING_SYSTEM.md)

These documents describe the implemented Lab 7 bounded profiles and shared
outbound scheduler. Live runs use `--delay-ms` > `TEST_STEP_DELAY_MS` >
mode default precedence, with a 1,000 ms live default and no live zero-delay
override. API categories and the combined 38-request/10-second budget are
enforced for setup, tests, retries, and cleanup. Live execution remains
workspace-isolated to `TRELLO_WORKSPACE_ID=sqe3grupo2` (`Grupo 2`).
After a live `429`, requests are held for at least 10 seconds or the longer
`Retry-After` / Trello interval header value. The shared cooldown applies to
later calls, including owned-resource cleanup and workspace verification; the
failed request is not retried automatically.

## Commit hook setup

Install Husky and hooks after dependencies are installed:

```sh
pnpm exec husky install
# commit-msg and pre-commit hooks are repository-managed under .husky/
pnpm exec husky
```

The `commit-msg` hook rejects every line matching `^Co-authored-by:` in a
case-insensitive manner. The pre-commit hook runs the repository lint-staged
checks.

## Unit and integration coverage

Run both test types before generating a combined coverage report:

```sh
pnpm test:coverage
pnpm test:integration:coverage
pnpm coverage:combine
```

`test:integration:coverage` uses the live runner's credential check, workspace
preflight, and cleanup verification. It remains opt-in and is excluded from
`make check` and standard CI. Run both coverage commands freshly before
combining; the combiner rejects missing inputs but cannot detect stale data.

| Output                                       | Coverage                        |
| -------------------------------------------- | ------------------------------- |
| `coverage/coverage-summary.json`             | Unit                            |
| `coverage/integration/coverage-summary.json` | Live integration/API            |
| `coverage/combined/coverage-summary.json`    | Unit, integration, and combined |
