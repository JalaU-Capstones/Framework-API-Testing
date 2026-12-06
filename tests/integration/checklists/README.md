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
