# Spike: Global Test Pacing (Environment and CLI)

**Status:** Proposed interface and architecture; not implemented.
**Research checked:** 2026-12-08.

## Goal

Provide one validated delay setting for all live API traffic from
`checklist`, `card`, `board`, and `labels`, so test-case concurrency or a
retry cannot bypass the team's Trello request budget. A pause only between
Jest test cases is insufficient: one case may issue multiple API calls during
setup, assertions, retries, or teardown.

## Proposed interface

Use one canonical environment variable and one runner option:

| Source      | Name                   | Meaning                                                          |
| ----------- | ---------------------- | ---------------------------------------------------------------- |
| Environment | `TEST_STEP_DELAY_MS`   | Minimum spacing in milliseconds between outbound Trello requests |
| CLI         | `--delay-ms <integer>` | Per-run override of the same setting                             |

Do not introduce a second alias such as `API_PACING_MS`; one name avoids
conflicting values across scripts and modules.

**Precedence:** CLI `--delay-ms` > `TEST_STEP_DELAY_MS` > mode-specific
default. The CLI value wins even when the environment variable is set to a
different valid value. Invalid values are errors with a clear message; they
must not silently fall back to a faster setting.

**Safe defaults:** offline unit and mocked tests use `0` ms because they do
not contact Trello. Opt-in live integration runs default to `1000` ms between
requests. Accept only base-10, finite integer milliseconds in a documented
range (proposed `0` through `60000`); reject negative, fractional, empty, or
non-numeric input. A zero delay is for offline/mocked runs only. Live runs
must apply the shared request-window budget even if a future operator
explicitly overrides the delay.

Example configuration and intended CLI shape:

```sh
# Environment configuration for a live run
TEST_STEP_DELAY_MS=1000 pnpm test:integration

# Per-run CLI override (proposed; requires runner implementation)
pnpm test:integration -- --delay-ms 1500

# CLI takes precedence over the environment variable (proposed)
TEST_STEP_DELAY_MS=2000 pnpm test:integration -- --delay-ms 1000
```

The CLI examples are a design proposal, not supported commands today:
`scripts/runIntegration.js` currently accepts only `--testNamePattern`, and
the tagged runner does not accept a pacing option. Do not rely on these
examples until the option is implemented and validated.

## Recommended architecture

1. Parse and validate the setting once in the top-level test runner. Pass a
   typed pacing configuration to Jest and integration preflight/verification;
   do not let each module independently parse environment variables.
2. Put pacing at the shared outbound Trello request boundary (the singleton
   Trello client or a common request-dispatch helper), not in duplicated
   `checklist`, `card`, `board`, and `labels` test hooks. Every attempt,
   including retries, setup, and cleanup, must pass through the same scheduler.
3. Use a shared queue plus rolling-window budget accounting across all four
   modules in the process. Enforce the proposed per-module allocations of 8
   checklist, 10 card, 12 board, and 8 labels requests per 10 seconds, with a
   combined ceiling of 38. The delay spaces requests; the rolling-window
   counter enforces the request ceiling. Neither mechanism substitutes for
   the other.
4. Record wait time, queued request count, module, and request outcome without
   logging credentials, tokens, or sensitive query parameters. Surface
   configuration errors and throttling explicitly.
5. On a `429`, stop raising demand, honor available rate-limit headers, back
   off conservatively, and let the soft-stop/cleanup policy finish safely.
   Do not assume Trello sends `Retry-After`; the official guide documents the
   interval/max/remaining headers, not a reset timestamp.

A process-local queue cannot coordinate separate Jest processes, developer
machines, or CI jobs. The default team policy is therefore one live run at a
time. If parallel live runs are later required, use a shared coordinator
keyed by API key and token and enforce the team/module budgets centrally;
independent per-process delays alone do not guarantee aggregate safety.

## Use in Lab 7 profiles

- **Ramp-up:** increase requested workload in stages while one shared queue
  enforces the request gap and rolling budget. Report requested versus
  achieved throughput; do not bypass the limiter to reach a target.
- **Spike:** request a short increase in concurrency. Use a mock for a true
  burst; live calls stay queued and within the safe window.
- **Stress:** sustain only the approved team cap for a declared short period.
  Stop on an unexpected `429`, workspace/cleanup failure, or agreed latency
  threshold. To test beyond the cap or deterministic `429` handling, use a
  mock response rather than exhausting the shared Trello quota.

Because pacing applies to each outbound request, it also covers multiple API
calls within one test case and cleanup activity. Record the effective delay
and achieved request rate alongside latency and response-size measurements
for reproducible local-versus-cloud comparisons.

## Implementation acceptance criteria

- Both runner entry points validate the same CLI and environment values;
  CLI precedence and mode-specific defaults are covered by focused tests.
- All module requests, retries, preflight, and cleanup use the same pacer.
- A test proves the scheduler prevents requests from exceeding the
  per-module/team window limits, including when modules enqueue together.
- Invalid configuration exits clearly before live API calls begin.
- Pacing does not weaken existing credential checks, workspace isolation,
  cleanup, or offline-test behavior.

## Sources and repository context

- [Trello REST API rate limits](https://developer.atlassian.com/cloud/trello/guides/rest-api/rate-limits/)
  for shared key/token quotas and response headers.
- [Test Execution Guide](TEST_EXECUTION_GUIDE.md) for current runner commands
  and integration safety requirements.
- [Jest Performance and Soft-Stop Spike](SPIKE_JEST_PERFORMANCE_AND_SOFT_STOP.md)
  for proposed workload profiles and failure handling.
