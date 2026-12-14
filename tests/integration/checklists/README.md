# Checklists integration tests

Run the opt-in suite locally with:

```sh
pnpm test:integration --testNamePattern=area:checklists
```

Set `TRELLO_API_KEY`, `TRELLO_TOKEN`, and `TRELLO_WORKSPACE_ID` in `.env`
before running. The suite is not part of the standard CI pipeline.

## Data and cleanup

The suite creates one temporary board, list and card in
`TRELLO_WORKSPACE_ID`, plus one read-only checklist shared by the GET cases.
Cases that change or delete a checklist create their own checklist on that
card. `afterAll` deletes only the board created by this run, which removes
every list, card, checklist and check item under it. Pre-existing boards are
never touched; the safe runner prints `Workspace verification passed` as
cleanup evidence.

## Latency

One request per CRUD operation is timed, without setup or teardown, and
printed as `[checklists latency] <operation> <ms> ms`. The documented initial
ceiling is 5,000 ms per request (`LATENCY_CEILING_MS`). Adjust it only with
the observed baseline recorded in the merge request.

## Fail-fast

If the board, list, card or read-only checklist cannot be created, setup
logs `[checklists setup]` and every case that needs them fails at once with
`Checklists integration prerequisite failed`, instead of sending requests
with invalid IDs. Cases that do not need them (CHK-04, CHK-12, CHK-13,
CHK-14) still run so the failure stays diagnosable.

Follow-up: stopping the whole integration run after the first prerequisite
failure belongs to the shared runner/lifecycle and is not changed here.

## Schema checks

Payloads are checked with the shared `validateSchema` and
`RESPONSE_SCHEMAS` (`checklist`, `checkItem`, `error`). The validator lists
every wrong field before the assertion fails, so one run shows all schema
mismatches of a response.

## Scope, performance profiles and payload

`checklistsScopeSuite.js` adds three suites that share one fixture
(`checklistsScopeEnvironment.js`): the offline double
(`checklistsMockServer.js`) in mock mode, or one owned board, list and card
in live mode. They run offline with:

```sh
WRITE_CHECKLISTS_PERFORMANCE=1 make test-module-integration-performance MODULE=checklists
```

Live, only through the safe runner with `TRELLO_WORKSPACE_ID=sqe3grupo2`
and a delay that keeps the whole module (setup, cleanup included) at or
below 8 requests per 10 s:

```sh
WRITE_CHECKLISTS_PERFORMANCE=1 make test-module-integration-performance MODULE=checklists LIVE=1 DELAY_MS=1300
```

| Suite                                   | Cases                                 | What it proves                                                                                                                                                |
| --------------------------------------- | ------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `checklists.items.integration.js`       | CHK-16..24                            | checkItem read/update/delete, positions, missing/malformed `idCard`, empty and 16,384-char names, bad state, owned-only cleanup                               |
| `checklists.performance.integration.js` | CHK-PERF, CHK-PERF-429, CHK-SOFT-STOP | `ramp-up`, `spike`, `stress`; first `429` stops load and reports backoff; a failed critical fixture blocks dependents with no requests and cleanup still runs |
| `checklists.payload.integration.js`     | CHK-25, CHK-26                        | same endpoint, three payload bands (32 / 1,024 / 8,192-char item names); `fields` and `checkItems=none` size comparison                                       |

Measurement boundaries (also written into every report):

- Latency is the elapsed time around each client call (`process.hrtime`),
  the same boundary as the labels and cards suites.
- Fixture setup and cleanup are excluded from latency but reported as
  `fixtureRequests` and `cleanupRequests` because they use quota.
- `payloadBytes` is the UTF-8 size of the raw body before JSON parsing;
  `wireBytes` is `Content-Length` when the body was not compressed.
- min / average / p95 / p99 use nearest-rank, with `sampleCount`, overall
  and per endpoint (`perEndpoint`).
- As in labels and cards, `requestedThroughput` and `achievedThroughput` are
  request counts: 8 / 16 / 38 in mock, 7 live (plus one cleanup DELETE).
- The first `429` stops the profile; `stoppedOn429` and `rateLimit.backoffMs`
  record it.

Reports go to `reports/checklists-api-<profile>.json` and
`reports/checklists-payload-bands.json`. They contain only method,
templated endpoint, status, timings, sizes and `x-rate-limit-*` /
`retry-after` headers: no URLs, IDs in paths, bodies, keys or tokens.

Large names travel in the JSON body: a 16 KB name in the query string is
rejected by Node with `431 Request Header Fields Too Large` before reaching
Trello.
