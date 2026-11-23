# Architecture Spike and ADR-001

## Spike investigation

### Question

Which architecture best supports a small team building an API test framework
for several related Trello resources while keeping requests, setup, and cleanup
consistent?

### Options compared

| Option                         | Structure                                                                                                                   | Advantages                                                                                          | Risks                                                                                                                                                       | Fit      |
| ------------------------------ | --------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------- | -------- |
| Monolithic script architecture | Requests, fixtures, assertions, and cleanup live together in one script or suite.                                           | Fast to start; little initial structure.                                                            | Duplicated setup, tight coupling, difficult isolation, and high change risk as modules grow.                                                                | Poor     |
| Page or service object model   | Each resource is represented by an object that combines operations and related test behavior.                               | Encapsulates resource operations and can be useful for complex workflows.                           | Page objects are designed for UI pages; service objects can accumulate fixtures, assertions, and transport responsibilities unless boundaries are enforced. | Moderate |
| Modular layered architecture   | API client, configuration, hooks, payload factories, utilities, resource modules, and tests have separate responsibilities. | Reuses transport and lifecycle code, supports offline unit tests, and makes module ownership clear. | Requires initial conventions and care to avoid unnecessary abstractions.                                                                                    | Strong   |

### Investigation result

The current framework already has a shared Axios client in
[`src/api/trelloClient.js`](../src/api/trelloClient.js), payload builders in
[`src/utils/testDataFactory.js`](../src/utils/testDataFactory.js), structured
logging in [`src/utils/logger.js`](../src/utils/logger.js), and tests grouped
by resource. A central hooks layer provides a reusable lifecycle
boundary without moving request assertions into a large shared object.

## ADR-001: Modular layered architecture

### Status

Accepted.

### Context

The framework tests Boards, Cards, Labels, and Checklists. Each module needs
authenticated requests, temporary test data, structured logs, and reliable
cleanup. Duplicating those concerns in each suite increases drift and makes
failures harder to diagnose. A monolithic design would make the growing set of
resource cases difficult to maintain. A page-object design does not map
naturally to a REST API.

### Decision

Use a modular layered architecture with these responsibilities:

| Directory                                                     | Responsibility                                                            |
| ------------------------------------------------------------- | ------------------------------------------------------------------------- |
| `src/api/`                                                    | Shared HTTP client and transport behavior.                                |
| `src/config/`                                                 | Environment-backed configuration provider.                                |
| `src/constants/`                                              | Stable, non-secret values shared by modules.                              |
| `src/hooks/`                                                  | Reusable test resource creation, lookup, and cleanup.                     |
| `src/models/`                                                 | Resource payload or response shape helpers when needed.                   |
| `src/utils/`                                                  | Cross-cutting logging, data factories, and small utilities.               |
| `src/boards/`, `src/cards/`, `src/labels/`, `src/checklists/` | Resource-specific service or workflow code, added when a module needs it. |
| `tests/`                                                      | Offline Jest tests grouped by resource and shared framework behavior.     |
| `tests/integration/`                                          | Opt-in live Trello suites, separated from the offline Jest run.           |

Module code calls the shared API client. Shared hooks own lifecycle operations.
Tests own assertions. Test data factories build payloads without network
access. Configuration contains no committed credentials.

### Runtime architecture

```mermaid
flowchart LR
    tests["Jest tests: offline and opt-in live"] --> hooks["Resource lifecycle hooks"]
    tests --> cards["Cards resource service"]
    tests --> context["Test context"]
    hooks --> transport["Shared Axios client"]
    hooks --> factories["Payload factories"]
    hooks --> context
    hooks --> logger["JSONL logger"]
    cards --> transport
    config["Environment configuration"] --> transport
    config --> reporter["Jest log reporter"]
    logger --> reporter
    transport --> trello["Trello REST API"]
    reporter --> reports["JSON and Markdown reports"]
```

The arrows show runtime dependencies, not a required call sequence. Tests own
scenario assertions; hooks own reusable setup and cleanup; resource services
own resource-specific operations. The context tracks temporary resource IDs,
while factories build request payloads without network access. Only
`src/api/trelloClient.js` creates the Axios instance. The reporter reads
execution logs and writes JSON and Markdown summaries.

### Folder structure

```mermaid
flowchart TD
    root["framework-api-testing/"] --> env[".env.example"]
    root --> quality["ESLint, Prettier, Makefile and GitLab CI"]
    root --> docs["docs/: ADRs and guides"]
    root --> collections["collections/: Postman source"]
    root --> projectConfig["config/: workspace settings"]
    root --> scripts["scripts/: quality and live-run checks"]
    root --> src["src/"]
    src --> api["api/: HTTP transport"]
    src --> config["config/: environment provider"]
    src --> context["context/: test state"]
    src --> cards["cards/: resource service"]
    src --> hooks["hooks/: setup and cleanup"]
    src --> utils["utils/: factories, logger and reporter"]
    root --> tests["tests/"]
    tests --> unit["resource and shared offline suites"]
    tests --> live["integration/: opt-in live suites"]
```

The diagram shows existing folders at this revision. `src/constants/`,
`src/models/`, and other resource services in the decision table are possible
extension points, not current directories. Add them only for a concrete need.

### Configuration and code quality

`.env.example` lists the Trello base URL, API key, token, and workspace ID.
The live runner requires the configured workspace to be accessible and its
name to be non-empty after trimming. It scopes cleanup to new test-prefixed
boards in that workspace and preserves baseline boards and other workspaces.
`src/config/configuration.js` loads local `.env` values and provides defaults
for non-secret settings. `.env` is Git-ignored; never commit credentials or
real tokens. CI must use protected and masked variables for any opt-in live
run. The standard offline suite needs no Trello credentials.

`package.json` connects ESLint and the test-structure checker through
`pnpm lint`. `.eslintrc.json` enforces JavaScript naming and unused-variable
rules and integrates Prettier. `.prettierrc` defines the shared format.
`make check` runs format, lint, line-limit, and offline test gates in order;
`pnpm format:check` verifies documentation formatting without rewriting it.
The Wiki is a separate repository and needs a separate formatting check.

Each resource has one unit test file named
`tests/<resource>/<resource>.test.js`. Group that resource's `GET`, `POST`,
`PUT`, and `DELETE` cases in method-level `describe` blocks rather than
fragmenting tests by verb. If live checks are needed, put the resource's
integration cases in one separate file at
`tests/integration/<resource>/<resource>.integration.test.js`. The test
structure check runs from `pnpm lint` and CI.

### File size policy

The line-count gate enforces maximum physical line counts, including blank
lines and comments:

| Directory                                     | Maximum lines per file |
| --------------------------------------------- | ---------------------: |
| `src/`                                        |                    200 |
| `tests/`                                      |                    250 |
| Top-level `config/`, `utils/`, and `scripts/` |                    150 |

Run `pnpm check:lines` or `make check-lines` during development. CI runs the
same gate, and `make check` includes it after formatting and lint checks. When
a file approaches its limit, split it by cohesive responsibility, keep module
interfaces focused, and update callers and tests together. Do not split a
resource's test cases into files by HTTP method.
Files nested under `src/`, including `src/config/` and `src/utils/`, use the
`src/` limit.

### Team organization procedure

Each owner follows the same steps before adding implementation code:

1. Start a feature branch from the active `laboratory#` branch using the
   individual branch naming rule in
   [`BRANCHING_STRATEGY.md`](BRANCHING_STRATEGY.md).
2. Create the resource source directory under `src/` and keep filenames in
   camelCase. Add only resource-specific behavior there; use `trelloClient`,
   shared hooks, factories, and the structured logger for common work.
3. Add or update the matching test file under `tests/<resource>/`. Keep every
   HTTP method for that resource in the same file and group cases with
   `describe` blocks. Test names must describe expected behavior and its
   condition. Mock the API client in unit tests. Put any live checks in the
   corresponding single file under `tests/integration/<resource>/`.
4. Keep test setup and teardown in shared hooks when another module can use
   the same lifecycle operation.
5. Run `pnpm format`, `pnpm lint`, `pnpm check:lines`,
   `pnpm test:coverage`, and `make check`. Include the results in the Merge
   Request.
6. Request review into the current laboratory branch. Do not push directly to
   `main`.

| Owner        | Source directory  | Test directory      |
| ------------ | ----------------- | ------------------- |
| `abotina`    | `src/labels/`     | `tests/labels/`     |
| `ctela`      | `src/cards/`      | `tests/cards/`      |
| `lfigueredo` | `src/checklists/` | `tests/checklists/` |
| `rrodriguez` | `src/boards/`     | `tests/boards/`     |

The directories are created when the corresponding resource implementation
requires them. The current shared hooks remain centralized in `src/hooks/`.

### Consequences

Positive consequences:

- Authentication, HTTP behavior, and error reporting use one client.
- Resource fixtures and cleanup have reusable, mockable APIs.
- Tests can remain offline and deterministic by mocking `trelloClient`.
- Resource ownership maps cleanly to source and test directories.
- Standard CI jobs run the offline suite without Trello credentials or live API
  calls.

Trade-offs:

- Contributors must learn and follow the layer boundaries.
- Shared hooks need focused unit tests because failures can affect multiple
  suites.
- Live integration tests remain dependent on authorized test credentials and
  must not be confused with offline unit tests. See
  [`TESTING_STRATEGY.md`](TESTING_STRATEGY.md) for the required commands and
  pipeline boundaries.
