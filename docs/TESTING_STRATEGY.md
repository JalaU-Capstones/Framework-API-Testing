# Testing Strategy

## Test layers

The framework keeps fast, deterministic unit tests separate from tests that
call the live Trello API.

The default Jest suite is offline. Live suites are checked in under
`tests/integration/` but run only when explicitly requested.

| Test type                  | Purpose                                                                                                        | Network    | Credentials                         | Command                             | Execution                                                       |
| -------------------------- | -------------------------------------------------------------------------------------------------------------- | ---------- | ----------------------------------- | ----------------------------------- | --------------------------------------------------------------- |
| Unit tests                 | Verify factories, hooks, request construction, validation, and error handling. Mock `src/api/trelloClient.js`. | None       | Not required                        | `pnpm test` or `pnpm test:coverage` | Every local run and standard CI pipeline                        |
| Live API integration tests | Verify real Trello behavior using authorized, disposable test resources and shared cleanup hooks.              | Trello API | `TRELLO_API_KEY` and `TRELLO_TOKEN` | `pnpm test:integration`             | Opt-in local runs or a dedicated, credential-protected pipeline |

`pnpm test` and `pnpm test:coverage` use `jest.config.js`, which excludes
`tests/integration/`. They must succeed without Trello credentials and must
never make external requests. Integration suites use
`jest.integration.config.js`. The `pnpm test:integration` runner checks the
non-empty credentials, verifies the configured workspace is accessible and
its name is non-empty, then snapshots the complete board inventory for that
workspace before starting Jest. Suite hooks delete only resources registered
as created by the current run. After all suites finish, the runner verifies
that registered resources are gone and that every pre-existing board is
unchanged; it does not delete unexpected resources to make the check pass.
Other workspaces and unrelated pre-existing boards are never mutated.
Missing credentials or workspace drift in an explicitly requested integration
run are errors, not reasons to silently skip tests.

Each Jest execution also writes append-only JSONL records under
`reports/logs/` and produces JSON and Markdown run summaries under
`reports/summary/`. The directories are disposable and Git-ignored. Set
`TEST_LOG_MAX_AGE_DAYS` or `TEST_LOG_MAX_RETAINED_RUNS` to adjust completed-run
retention.

## File structure

Keep all tests for a resource and test type together:

```mermaid
flowchart TD
    tests["tests/"] --> boards["boards/"]
    boards --> boardTests["boards.test.js"]
    tests --> cards["cards/"]
    cards --> cardTests["cards.test.js"]
    tests --> integration["integration/"]
    integration --> integrationCards["cards/"]
    integrationCards --> cardIntegrationTests["cards.integration.test.js"]
```

Use one file per resource for unit tests and, only when needed, one separate
file for that resource's live integration tests. In each file, group `GET`,
`POST`, `PUT`, and `DELETE` cases in method-level `describe` blocks. Do not
split a resource into files by HTTP verb. Shared framework tests such as hooks
and utilities remain in their shared test directories. A test file must not
exceed 250 lines. Run `pnpm check:lines` to verify the limit; CI and `make
check` enforce it. Refactor reusable fixtures and helpers when needed without
fragmenting resource test cases by HTTP verb. The test-structure check runs as
part of `pnpm lint` and CI.

## Standard pipeline behavior

Merge request and branch pipelines run linting, formatting checks, and
`pnpm test:coverage`. This command runs only offline unit tests. Standard
pipelines do not run `pnpm test:integration`, do not need Trello credentials,
and must not fail because protected Trello variables are unavailable. Keep
credential checks out of the default test command.

Live integration tests may run locally or in an explicitly configured,
dedicated pipeline. Store credentials only as protected and masked CI
variables; never commit them or print them in logs. A dedicated pipeline must
be restricted to an authorized context and should not run automatically for
untrusted merge-request code.

## Rate limits and resource safety

GitLab free-tier shared runner capacity and CI minutes are limited. Keep live
API checks out of every push and merge-request pipeline. Run them only when
needed, through an opt-in local command or a deliberately scheduled or manual
dedicated pipeline. Limit parallel jobs and API requests, avoid unnecessary
retries, and clean up created resources even when assertions fail. Use an
authorized test workspace and never target personal or production data.

Trello rate limits also apply to live requests. Keep suites focused, reuse
resources only when isolation remains reliable, and ensure cleanup and retry
behavior cannot create request loops.

Live integration resources use the reserved `SQE3 BRD-`, `SQE3 DDT-`, and
`SQE3 TEST-` board-name prefixes. The runner snapshots matching IDs before the
run so existing boards with these prefixes are preserved. Hooks track resource
IDs and clean children before boards; final workspace cleanup is a safety net
for boards whose creation or deletion response was interrupted. Only transient
network/socket errors and retryable server responses receive a bounded retry
with backoff.

Critical setup and resource-creation failures stop dependent operations.
Dependent cases must retain actionable failure details and must not be
reported as passed; independent negative tests may continue. Shared fixtures
must remain read-only across cases or be reset per case so setup/teardown
reuse cannot leak mutable state. Broader cross-suite fail-fast, performance,
and efficiency work remain non-blocking follow-ups.

MR evidence should include the reproducible command and result, runtime/OS,
non-secret workspace description, measured request latency in milliseconds
(excluding setup and cleanup), and the runner's cleanup and inventory
verification. Never include API keys, tokens, or other secrets.

## Laboratory 7 performance research

The proposed ramp-up, spike, and stress profiles; response-time and payload
measurements; soft-stop policy; and global pacing design are documented in
[the Jest performance spike](SPIKE_JEST_PERFORMANCE_AND_SOFT_STOP.md),
[the Trello rate-limit spike](SPIKE_TRELLO_RATE_LIMITS_2026.md), and
[the global pacing spike](SPIKE_GLOBAL_PACING_SYSTEM.md). These are not
implemented runner features. Any live performance check must remain opt-in,
use the safe workspace runner, respect the shared team budget, and preserve
cleanup verification. Use mocked tests for workloads that would exceed the
team's live API budget.

## Commands

```sh
# Offline suite; no Trello secrets and no network access
pnpm test
pnpm test:coverage

# Explicit live suite; requires non-empty credentials and an accessible
# TRELLO_WORKSPACE_ID whose Trello workspace has a non-empty name
pnpm test:integration
```

See [`CODING_CONVENTIONS.md`](CODING_CONVENTIONS.md) for test naming and
[`TEST_ORGANIZATION_AND_NAMING_CONVENTIONS.md`](TEST_ORGANIZATION_AND_NAMING_CONVENTIONS.md)
for test tags and file organization. See
[`TEST_EXECUTION_GUIDE.md`](TEST_EXECUTION_GUIDE.md) for type, area, priority,
suite, and exclusion filters, and
[`FRAMEWORK_HOOKS_GUIDE.md`](FRAMEWORK_HOOKS_GUIDE.md) for resource lifecycle
and cleanup helpers.
