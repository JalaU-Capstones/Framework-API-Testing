# Spike: Trello REST API Rate Limits (2026)

**Status:** Research and operational recommendation; no rate-limit scheduler is
implemented by this spike.
**Research checked:** 2026-12-08.

## Official limits

The Atlassian Developer rate-limit guide, last updated 2026-10-01, is the
primary reference. Atlassian Support confirms the general key and token
quotas.

| Scope        |                      Published limit | Applies to                                                    |
| ------------ | -----------------------------------: | ------------------------------------------------------------- |
| API key      |  300 requests per 10-second interval | All tokens issued for that key, combined                      |
| API token    |  100 requests per 10-second interval | Requests made with that token                                 |
| `/1/members` | 100 requests per 900-second interval | Requests to this route; they also consume key and token quota |

The documentation describes these as interval limits and supplies rate-limit
headers with the interval length, maximum, and remaining count. The current
guide does not specify a precise window-boundary/reset algorithm or document a
`Retry-After` header. Do not assume a fixed clock-aligned reset. Read the
response headers where available and apply a conservative wait of at least
the reported interval before retrying a throttled request.

### 429 and other limit errors

An exceeded request quota returns HTTP `429 Too Many Requests`. The response
body distinguishes the common cases:

```json
{ "error": "API_TOKEN_LIMIT_EXCEEDED", "message": "Rate limit exceeded" }
```

```json
{ "error": "API_KEY_LIMIT_EXCEEDED", "message": "Rate limit exceeded" }
```

The Developer guide also documents an escalation: after more than 200 `429`
responses for an API key, Trello returns `429` for the remainder of that key's
10-second window. Treat any `429` as a stop-and-back-off signal rather than
retrying rapidly. For the documented general limits, wait at least 10 seconds
from observing the throttle, add small random jitter to prevent synchronized
retries, then resume only if the run remains within its budget. For
`/1/members`, use at least 900 seconds. Do not infer reset timing from the
HTTP status alone.

`API_TOKEN_DB_LIMIT_EXCEEDED` is a separate, uncommon database-query-time
limit, not a request-count quota. Reduce expensive queries and response sizes
and back off; Atlassian does not publish a universal retry interval for it.

### Special routes and response-size limits

- `/1/members`, `/1/membersSearch`, and `/1/search` have stricter special
  limits because they expose or search user-account information. The current
  official guide publishes the numeric 100-per-900-seconds value for
  `/1/members` only; it does not publish numeric quotas for
  `/1/membersSearch` or `/1/search`. Avoid these routes in routine tests and
  do not invent a numeric allowance for them.
- A request to `/1/members` consumes its special-route, API-key, and token
  quota. Nested routes such as `/1/members/me/boards/` do not consume the
  `/1/members` special-route quota, but still consume key and token quota.
  Prefer resource-nested routes such as `/1/boards/:id/members` or
  `/1/organizations/:id/members` when they provide the required data.
- Large responses can be limited independently of request rate. For example,
  returning all cards and all their actions can produce
  `API_TOO_MANY_CARDS_REQUESTED`. The guide does not publish a universal
  numeric response/action cap. Fetch the resource collection first, then
  retrieve only the needed actions in smaller requests.
- Response headers include `x-rate-limit-api-token-interval-ms`,
  `x-rate-limit-api-token-max`, `x-rate-limit-api-token-remaining`, and the
  corresponding `api-key` headers. The documented example reports 10,000 ms,
  100 token requests, and 300 key requests. Sample and retain these headers
  (without credentials) with test evidence.

## Safe Laboratory 7 team budget

Assume all module work shares the project's API key and may share one token.
Budgets below are **team operating caps**, not Trello-published limits. Count
every outbound request, including setup, workspace preflight, retries,
resource cleanup, and final verification.

| Owner                     | Module           | Maximum requests in any 10-second interval |
| ------------------------- | ---------------- | -----------------------------------------: |
| Laura                     | `checklist`      |                                          8 |
| Catalina                  | `card`           |                                         10 |
| Rodys                     | `board`          |                                         12 |
| Alejandro                 | `labels`         |                                          8 |
| **Combined team ceiling** | All four modules |                                     **38** |

The 38-request ceiling is below 40% of one token's published 100-request
quota and leaves at least 62 requests per token interval for runner setup,
cleanup, and unforeseen shared activity. It is also well below the 300-request
API-key quota. The module values are allocations within that shared ceiling,
not additive allowances for separate concurrent runs. If a team member uses a
different token under the same key, the combined key budget still applies.

### Operating rules

1. Run live tests through the repository's safe integration runner, using the
   authorized `TRELLO_WORKSPACE_ID` (`sqe3grupo2` / `Grupo 2`); do not invoke
   Jest directly for live suites. Preserve the runner's workspace snapshot,
   registered-resource cleanup, and final inventory verification.
2. Serialize team live runs by default. A process-local delay or budget cannot
   coordinate separate machines or CI jobs. If parallel live runs are
   approved, they need a shared coordinator enforcing the API-key, token, and
   module buckets; otherwise the sum of independent runners is unbounded.
3. Keep all module tests within their allocated 10-second budget, including
   fixture creation and strict cleanup of test-created resources. Reuse
   read-only fixtures where safe; never delete pre-existing workspace data.
4. Do not use `/1/members`, `/1/membersSearch`, or `/1/search` for routine
   module tests. If a test genuinely needs one, get team approval, schedule it
   separately, and stay far below its documented limit; no numeric budget is
   assumed for the two routes whose limits are unpublished.
5. On the first `429`, stop increasing load, record status, error code,
   endpoint, timestamp, and rate headers, then back off for the applicable
   interval. Do not run a loop of rapid retries. Ensure cleanup still runs;
   cleanup requests also consume quota.
6. Strictly clean up every resource created by a test, even after assertion or
   request failure. Never target a personal or production workspace.

## Lab 7 evidence

Rubric Activities #1 and #2 should explain the difference between token,
key, special-route, database-time, and response-size limits; show redacted
`429` error codes and relevant rate headers; and identify whether a throttle
was caused by request volume, shared parallel traffic, or an expensive/large
response. A controlled test must not intentionally exhaust the shared
workspace quota.

For response-time versus payload-size analysis, capture the endpoint,
HTTP status, elapsed time in milliseconds, response-body byte size, and
available rate headers for each request. Compare like endpoints and report
the sample count and percentile methodology; do not treat body size as the
wire size unless measuring the transfer representation. Compare local and
cloud runs using the same test selection, workspace conditions, and pacing,
and record runtime, OS/runner region, and time. Separate network variability
from Trello processing time and note that shared key/token use can affect
either environment.

## Sources

- [Atlassian Developer: Trello REST API rate limits](https://developer.atlassian.com/cloud/trello/guides/rest-api/rate-limits/) (page states last updated 2026-10-01; accessed 2026-12-08).
- [Atlassian Support: Trello API rate limits](https://support.atlassian.com/trello/docs/api-rate-limits/) (accessed 2026-12-08).
