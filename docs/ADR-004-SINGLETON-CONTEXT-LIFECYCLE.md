# ADR-004: Singleton Request Manager and Test Context Lifecycle

## Status

Accepted.

## Context

`src/api/trelloClient.js` exports one configured Axios client. The framework
also uses shared hooks for resource creation, lookup, cleanup, and structured
logging. Week 4 requires clear preconditions, postconditions, test context
variables, and a documented Singleton relationship.

## Decision

Treat the shared Axios client and its configuration provider as process-level
Singleton resources. Node.js module caching is the implementation mechanism.
Consumers must require or import the shared module instead of creating a new
Axios client for each resource or test.

The Singleton request manager is responsible for:

- base URL configuration
- common authentication parameter injection
- shared request interceptors
- transport-level error representation
- access through one stable module export

The Singleton must not own Jest assertions, resource payload schemas,
suite-specific state, or cleanup policy.

| Case                  | Call                                                           |
| --------------------- | -------------------------------------------------------------- |
| BRD-09 no credentials | `trelloClient.get(path, { skipAuth: true })`                   |
| CHK-06 invalid key    | `trelloClient.put(path, null, { params: { key: 'invalid' } })` |

The Singleton relationship is:

```mermaid
flowchart TD
    testSuite["Test / Jest suite"] --> hooks["src/hooks or resource module"]
    hooks --> client["src/api/trelloClient.js (single exported Axios instance)"]
    client --> configuration["src/config/configuration.js (single frozen configuration provider)"]
    configuration --> trello["Trello REST API"]
```

## Test context

Test context variables belong to the current test or suite, not to the shared
Singleton. Each suite or case owns an explicit context object containing only
needed identifiers and values, for example:

- `runId`
- `testCaseId`
- `datasetCaseId`
- `boardId`
- `listId`
- `cardId`
- `labelId`
- `checklistId`
- `createdResourceIds`

Jest setup and teardown set the lifecycle boundary. Context variables must
be reset before a case, and resource IDs must be cleared after cleanup.
Parallel workers must keep context in their local Jest process or test scope,
never in module-global mutable state.

## Preconditions and postconditions

Preconditions create only the resources required by the case and verify that
returned identifiers are available. Preconditions must:

- validate required names and identifiers
- use the shared client through hooks
- bind created identifiers to test context
- log structured hook start and completion events

Postconditions run cleanup in `afterEach`, `afterAll`, or an equivalent
guaranteed teardown path. Cleanup must attempt every created resource, isolate
cleanup failures, and log hook failures before rethrowing or aggregating.
Assertions must not be hidden inside hooks.

The integration runner validates only `TRELLO_WORKSPACE_ID`, including that
the accessible workspace has a non-empty trimmed name. It snapshots existing
test-prefixed boards there and cleans only new test-prefixed boards in that
workspace. Resource deletes and final verification reads retry transient
network/socket failures with a bounded backoff; unrelated workspaces and
pre-existing boards are not cleanup targets.

When a suite creates dependencies, cleanup order must be reverse of creation
where Trello resource ownership requires it, for example remove dependent
Cards before Checklists or Labels as applicable.

## Alignment with layers

- `src/api/` owns transport and the Singleton.
- `src/config/` owns environment-backed configuration.
- `src/hooks/` owns reusable preconditions and postconditions.
- `src/utils/` owns factories and cross-cutting structured logging.
- Resource modules own resource operations and workflows.
- Tests own scenario setup, data binding, assertions, and cleanup selection.

## Consequences

Positive:

- One authenticated transport instance is reused by the framework.
- Suite state is explicit and can be isolated under parallel workers.
- Hook lifecycle failures are visible and cleanup remains repeatable.
- Tests can mock the same client module consistently.

Trade-offs:

- Module caching and Jest isolation require careful test mocks.
- Stateful mutable context must remain test-scoped.
- Live resource cleanup must handle partial setup and assertion failures.
