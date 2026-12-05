# Labels integration tests

Run the opt-in suite locally with:

```sh
pnpm exec jest --runInBand -c jest.integration.config.js tests/integration/labels/labels.integration.test.js
```

Set `TRELLO_API_KEY`, `TRELLO_TOKEN`, and `TRELLO_WORKSPACE_ID` in `.env`
before running. The suite creates a temporary board in that workspace and
removes only the labels and board created by the run. The representative
single-request latency measurement is printed as `[labels latency]`.

The board prerequisite fails fast for dependent tests while independent
negative cases still run. Follow-up: cross-suite fail-fast after a resource
creation failure belongs in the shared integration runner/lifecycle and is
intentionally not changed by this item.
