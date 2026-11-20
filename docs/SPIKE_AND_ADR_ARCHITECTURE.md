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
    tests["Jest test layer"] --> hooks["Shared hooks layer"]
    tests --> resources["Resource service layer"]
    hooks --> utilities["Factory and utility layer"]
    hooks --> transport["HTTP transport layer"]
    resources --> transport
    configuration["Environment configuration layer"] --> transport
    transport --> api["Trello REST API"]
```

The arrows represent dependencies. Tests own scenario assertions; hooks own
reusable resource setup and cleanup; factories build payloads without network
access; resource services contain resource-specific operations. Only the
transport layer owns the configured Axios instance. Configuration reads
runtime values and never stores committed credentials. This diagram describes
existing layer boundaries, not new Singleton or dataset behavior.

### Folder structure

```text
framework-api-testing/
|-- .env.example                 # Variable names and safe placeholders
|-- .eslintrc.json               # JavaScript lint and naming rules
|-- .prettierrc                  # Formatting rules
|-- .gitlab-ci.yml               # Offline quality pipeline
|-- config/                      # Reserved for non-secret configuration
|-- docs/                        # Architecture decisions and guides
|-- scripts/                     # Local structure and quality checks
|-- src/
|   |-- api/                     # Shared HTTP transport
|   |-- cards/                   # Card-specific service operations
|   |-- config/                  # Environment-backed provider
|   |-- hooks/                   # Reusable setup and cleanup
|   `-- utils/                   # Factories and cross-cutting utilities
|-- tests/
|   |-- <resource>/              # Offline resource suites
|   |-- hooks/                   # Hook unit suites
|   |-- utils/                   # Utility unit suites
|   `-- integration/<resource>/  # Opt-in live resource suites
|-- jest.config.js               # Offline test configuration
|-- jest.integration.config.js   # Live test configuration
|-- Makefile                     # Local quality targets
`-- package.json                 # Scripts and dependencies
```

`src/constants/`, `src/models/`, and other resource modules in the decision
table are extension points, not existing directories. Add them only when a
specific resource needs them; do not create empty architectural layers.

### Configuration and code quality

`.env.example` lists the Trello base URL, API key, token, and workspace ID.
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
