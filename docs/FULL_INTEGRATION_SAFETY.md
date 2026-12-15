# Safe full-suite integration coverage

Run live integration coverage only after authorization for the approved workspace
and run-created boards, lists, cards, checklists, and labels. Never use pre-existing
resources as mutation targets or run live load profiles.

## Rate-limit soft stop

Set `TEST_STOP_ALL_MUTATIONS_ON_429=1` when invoking the safe integration runner.
After a live HTTP 429 or Trello key/token-limit response, the client waits for the
shared backoff and blocks subsequent POST, PUT, and PATCH requests before pacing
or network dispatch. GET verification and DELETE cleanup remain available.
There is no automatic retry of the rate-limited request.

Without this opt-in flag, the existing board-only mutation stop is unchanged.
The stop latches in the client process. With `TEST_RUN_LEDGER_FILE` configured,
it also creates a sibling `.mutations-stopped` marker shared across isolated
clients and Jest suites in that run. The marker contains no resource data or
credentials; it does not modify the ownership ledger. Preserve it on failure
and do not rerun blindly after a live limit.

## Coverage evidence

Use `JEST_INTEGRATION_COVERAGE=1` with `scripts/runIntegration.js`, approved
workspace credentials, and conservative shared pacing. Keep global coverage
thresholds unchanged. A board-only filter does not execute the other modules
included in global coverage. Report live results separately from mock profiles,
and require successful final cleanup and pre-existing-board verification.
