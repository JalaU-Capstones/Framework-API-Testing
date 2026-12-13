# Boards live API checks

Run with the documented Trello credentials and workspace configured:

```sh
node scripts/runIntegration.js --testNamePattern='\[area:boards\]'
```

The safe runner snapshots the workspace and verifies run-owned cleanup afterward.
Live checks are opt-in and are not part of standard CI.

Board responses must contain a nonempty name, ID, description, closed flag,
workspace ID, and URL. Optional short URLs and links, preferences, and board
state flags are type-checked only when returned by Trello.

BRD-02 GET, BRD-03 PUT, BRD-05 POST, and BRD-06 DELETE log request latency
in milliseconds. The initial ceiling is 5,000 ms per request; setup, follow-up
reads, and cleanup are excluded. Adjust the ceiling only from a recorded live
baseline, with the reason in the MR.

## Lab 7 HTTP performance profiles

Run all three profiles against a local HTTP mock:

```sh
WRITE_BOARD_PERFORMANCE=1 pnpm test:module:integration:performance -- --module boards
```

Select one profile (`ramp-up`, `spike`, or `stress`):

```sh
WRITE_BOARD_PERFORMANCE=1 pnpm test:performance -- --module boards --profile spike
```

The canonical board suite registers `boardHttpPerformanceSuite.js`. Requests
pass through the shared `trelloClient` to an ephemeral `127.0.0.1` HTTP server.
Latency uses a real monotonic clock, not fixed values or a virtual clock.
These results measure the local mock/client path, not live Trello performance.

Reports are printed as JSON. With `WRITE_BOARD_PERFORMANCE=1`, they are also
saved to `reports/boards-http-<profile>.json`. Reports contain endpoint labels,
status counts, min/average/p95/p99, nearest-rank percentile method, sample counts,
decoded UTF-8 JSON body bytes, and requested/achieved requests per second.
Nested board queries support payload/latency comparison; this is not proof that
payload size alone causes latency changes. Small samples make p99 unstable.

Board/list fixtures and owned-resource cleanup are outside measured requests.
Cleanup verifies the mock inventory and restores the client/environment.
Bounded stages stop on throttling, request-count, latency, or deadline limits.
Deterministic HTTP 429 coverage does not exhaust a live quota.

High-volume board profiles are mock-only; `--live` is rejected. Live board audit
cases must use the safe integration runner with the approved Grupo 2 workspace.
All live requests, preflight, retries and cleanup pass through the shared pacer:
board cap 12 requests/10 seconds, combined ceiling 38 requests/10 seconds.
The filesystem ledger coordinates local processes sharing an API key, not
separate machines. Serialize team live runs; do not infer global coordination.
On live 429, new board writes stop while GET verification and DELETE cleanup
remain available after conservative backoff. Quota failures are not replayed.

The offline CI test job also executes the mock HTTP profiles after unit coverage.
It does not enable live Trello execution or change deployment gates.

Board ownership follows the executing suite, not the test-name filter spelling.
Common preflight requests conservatively consume each module allocation once.
