# Spike: Jest Performance Profiles and Soft Stop

**Status:** Implemented with bounded offline Jest profiles and an explicit
dependency-soft-stop utility. Live Trello use remains workspace-isolated and
subject to the shared outbound pacer.
**Research checked:** 2026-12-08.

## Fit for this repository

Jest is already the repository's test runner. It is a practical choice for
repeatable API latency checks, request/response assertions, deterministic
mock-based load experiments, and small, carefully bounded live API samples.
The framework keeps offline tests separate from opt-in Trello integration
tests; live execution must continue through `pnpm test:integration` so
workspace preflight, resource ownership, cleanup, and inventory verification
remain in force.

Jest is not a dedicated load generator. A Jest test suite is not a reliable
virtual-user scheduler, and concurrent workers can create uncontrolled bursts
against Trello. Prefer `--runInBand` for the live API checks used here and
measure achieved request rate rather than assuming a requested concurrency
was achieved. Use a dedicated load-testing tool against a mock or explicitly
approved isolated target when the objective requires many concurrent
clients, sustained high throughput, or precise arrival-rate control. Do not
raise traffic against the shared team key to discover where Trello starts
rejecting requests.

## Proposed profiles

Profiles are workload shapes, not permission to exceed the safe budgets in
[the rate-limit spike](SPIKE_TRELLO_RATE_LIMITS_2026.md). Run mocked profiles
offline first. Live profiles must use the safe integration runner and a
shared request pacer; requests over the current team budget are queued or the
profile is stopped.

| Profile   | Workload shape                                                     | Safe use in this framework                                                                                                                                                                                |
| --------- | ------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `ramp-up` | Increase requested concurrency or request rate in measured stages. | Raise demand gradually; have the shared pacer enforce the rolling-window budget. Report both requested and achieved rate at each stage.                                                                   |
| `spike`   | Apply a short, sudden increase in demand.                          | Prefer a mock for a true simultaneous burst. A live run may request a short increase, but the pacer must queue it within the safe budget; never disable pacing to force a `429`.                          |
| `stress`  | Sustain the highest planned workload and observe degradation.      | Sustain only the approved team cap for a short, declared duration. Stop on an unexpected `429`, cleanup/preflight failure, or agreed latency/error threshold. Use a mock to test behavior beyond the cap. |

For each profile, define endpoint selection, payload-size bands, duration,
warm-up period, planned rate, maximum request count, stop threshold, and
cleanup behavior before execution. Keep fixture setup and cleanup outside the
measured endpoint latency, while still counting their API calls against the
rate budget. Do not mix reads and writes without documenting the resulting
resource mutations.

## Measurement and reporting

Measure each individual HTTP attempt with a monotonic clock around the
request/response. Retain the endpoint template (without IDs or credentials),
status/error, attempt number, elapsed milliseconds, and response-body size.
If a request is retried, report each attempt and total operation time
separately so backoff does not disappear from the result.

For a run, report sample count, minimum, arithmetic mean, p95, and p99
latency. State the percentile method and sample count; p99 is especially
unstable with small samples. Keep errors and `429`s visible as separate
outcomes rather than dropping them from the report or treating them as normal
successful latency samples.

Measure response-body bytes consistently (for example, UTF-8 bytes of the
decoded JSON representation) and label that measure accurately. Preserve the
response `Content-Length` separately when available; the decoded body size is
not necessarily the compressed on-wire size. Group results by endpoint and
payload-size band, then compare latency distributions. This supports a
response-time-versus-payload analysis but does not, by itself, prove payload
size caused a latency change.

For local-versus-cloud comparison, run the same selection, data shape,
request budget, and pacing from each environment. Record Node/Jest versions,
OS, runner or region, timestamp, sample count, and whether the same API key
and token were shared with other runs. Present latency percentiles, payload
sizes, statuses, and `429` counts side by side. Redact credentials, tokens,
personal data, and resource identifiers from logs and presentation material.

The final Lab 7 presentation (Activity #4) should include the reproducible
command/profile, environment, measured results, any `429` evidence and
handling, observed payload/latency comparison, defects or limitations found,
and the safe runner's cleanup verification. For Activity #3, explain why
Jest fits small API performance checks, where it is insufficient as a load
generator, and when a dedicated tool or mock is more appropriate.

## Proposed soft-stop behavior

Jest's global bail option is a fail-fast switch, not a dependency-aware
soft-stop policy. It does not by itself identify which later cases depend on
a failed prerequisite or produce a useful `blocked` state for them. Do not
silently return from dependent tests (which can look green), and do not
disable teardown when a test fails.

For a future Lab 7 runner, maintain an explicit test-case manifest containing
case ID, prerequisite IDs, criticality, and the Jest selection for that case.
Execute eligible live cases serially under one run ledger:

1. Record each case as `pending`, `running`, `passed`, `failed`, or
   `blocked`; only mark `passed` when its test body actually ran and passed.
2. When a critical case fails, stop scheduling the remaining dependent cases
   and any later steps in that scenario. Mark each unexecuted case
   `blocked`/`skipped` with the failed prerequisite ID and diagnostic; never
   report it as passed.
3. Independent cases may continue only when the manifest explicitly marks
   them independent and the run policy allows it. Do not continue tests that
   could use missing IDs, mutate uncertain state, or make cleanup unsafe.
4. Always run `afterEach`/`afterAll` teardown, registered-resource cleanup,
   workspace verification, and report finalization in `finally`-equivalent
   paths. Preserve the original failure if cleanup also fails, and report
   both diagnostics.
5. Exit non-zero if any case failed or was blocked by a critical failure,
   while keeping `blocked` distinct from an executed test failure in the
   report.

The integration runner executes Jest with `--runInBand`, checks workspace
preflight, forwards the safe test-name filter, and verifies cleanup after the
Jest process. The explicit dependency utility and deterministic labels profiles
are implemented and unit-tested. Live case orchestration still uses Jest's
suite lifecycle rather than a separate per-case manifest; critical
prerequisite failures must continue to preserve teardown and cleanup.

## Sources and repository context

- [Jest CLI options](https://jestjs.io/docs/cli) for execution controls such as
  `--runInBand` and bail behavior.
- [Test Execution Guide](TEST_EXECUTION_GUIDE.md) for safe live-test commands
  and workspace cleanup.
- [Testing Strategy](TESTING_STRATEGY.md) for test-layer boundaries and
  integration-test safety.
