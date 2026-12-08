# Trello REST API Testing Framework

[![Pipeline](https://gitlab.com/jala-sqe3-group-2/framework-api-testing/badges/main/pipeline.svg)](https://gitlab.com/jala-sqe3-group-2/framework-api-testing/-/pipelines)
[![Coverage](https://gitlab.com/jala-sqe3-group-2/framework-api-testing/badges/main/coverage.svg)](https://gitlab.com/jala-sqe3-group-2/framework-api-testing/-/pipelines)
[![License: MIT](https://img.shields.io/badge/License-MIT-green.svg)](LICENSE)

JavaScript API automation for the Trello REST API. The framework organizes
coverage into **Cards**, **Boards**, **Labels**, and **Checklists**, with Jest
tests, shared Axios client configuration, reusable lifecycle hooks,
lint/format checks, and Docker/CI support.

**Course:** Jala University - Software Quality Engineering 3, Section B

**Professor:** Mauricio Viscarra

**Practitioner:** Jorge Ramirez

## Quick start

Requirements: Node.js 20 or newer. The project pins pnpm 12.19.0 in
`package.json`; use Corepack to activate that version.

```sh
corepack enable
corepack prepare pnpm@12.19.0 --activate
pnpm install --frozen-lockfile
cp .env.example .env
pnpm test
pnpm lint
```

Or, after pnpm is available:

```sh
make install
make check
```

To configure a live Trello test account, fill in `.env` using `.env.example`.
The `.env` file is ignored by Git. Never commit API keys, tokens, or real
workspace credentials. Unit and smoke tests run offline and do not require
credentials.

## Common commands

| Command                            | Purpose                                            |
| ---------------------------------- | -------------------------------------------------- |
| `pnpm test`                        | Run offline Jest tests serially                    |
| `pnpm test:filter`                 | Run tagged tests (unit tests by default)           |
| `pnpm test:coverage` / `make test` | Run offline tests and create coverage reports      |
| `pnpm test:integration`            | Run opt-in live tests; requires Trello credentials |
| `pnpm test:integration:filter`     | Run selected live tests through the safe runner    |
| `pnpm lint` / `make lint`          | Check JavaScript with ESLint                       |
| `pnpm lint:fix`                    | Automatically fix supported lint findings          |
| `pnpm format` / `make format`      | Format project files with Prettier                 |
| `pnpm format:check`                | Check formatting without modifying files           |
| `make check`                       | Check formatting, lint, line limits and tests      |
| `pnpm test:allure`                 | Run offline tests and write Allure results         |
| `pnpm report:build`                | Build a local Allure report in `public/`           |
| `pnpm report:open`                 | Open the generated report locally                  |
| `make help`                        | List Make targets                                  |

The latest published Allure report is available on
[GitLab Pages](https://framework-api-testing-71ed55.gitlab.io/).

## Docker

Docker Engine and the Compose plugin are required. The optional `.env` file is
loaded when present; API credentials are not required for offline smoke tests.

```sh
docker compose build
docker compose run --rm api-tests
docker compose run --rm lint
```

The image uses Node 22 because the current Allure CLI requires Node 22.18 or
newer; the core package still supports Node 20 and newer. Run report capture
and generation in one container because generated report files are otherwise
ephemeral:

```sh
docker compose run --rm api-tests sh -c 'pnpm test:allure && pnpm report:build'
```

For live verification, configure `.env` and run the safe workspace-isolated
runner inside the container:

```sh
docker compose run --rm api-tests pnpm test:integration
```

Test coverage is written to `coverage/` on the host; other generated report
files stay in the one-off container. Equivalent shortcuts are `make
docker-build`, `make docker-test`, and `make docker-lint`.

## Architecture

The current structure follows the [architecture decision and diagrams](docs/SPIKE_AND_ADR_ARCHITECTURE.md#adr-001-modular-layered-architecture):

```text
src/
|-- api/       # Shared Axios transport
|-- cards/     # Card-specific service
|-- config/    # Environment-backed configuration
|-- context/   # Per-test resource tracking
|-- hooks/     # Reusable setup and cleanup
`-- utils/     # Factories, logging and reporting

tests/
|-- boards/, cards/, checklists/, labels/  # Offline resource suites
|-- context/, hooks/, lifecycle/, singleton/, utils/  # Framework suites
`-- integration/  # Opt-in live resource suites
```

The repository also contains `collections/`, `config/`, `docs/`, and `scripts/`.
The diagrams distinguish existing folders from planned extension points.

Architecture and team references:

- [Architecture Spike and ADR-001](docs/SPIKE_AND_ADR_ARCHITECTURE.md)
- [Design Patterns](docs/DESIGN_PATTERNS.md)
- [Coding Conventions](docs/CODING_CONVENTIONS.md)
- [Code Review Guidelines](docs/CODE_REVIEW_GUIDELINES.md)
- [Testing Strategy](docs/TESTING_STRATEGY.md)
- [Test Organization and Naming Conventions](docs/TEST_ORGANIZATION_AND_NAMING_CONVENTIONS.md)
- [Test Execution Guide](docs/TEST_EXECUTION_GUIDE.md)
- [Commit Conventions](docs/COMMIT_CONVENTIONS.md)
- [Execution Reporting (ADR-005)](docs/ADR-005-EXECUTION-REPORTING.md)
- [Framework Hooks Guide](docs/FRAMEWORK_HOOKS_GUIDE.md)
- [Branching Strategy](docs/BRANCHING_STRATEGY.md)

## Environment variables

| Variable              | Description                                                     |
| --------------------- | --------------------------------------------------------------- |
| `TRELLO_BASE_URL`     | Trello API base URL; defaults to `https://api.trello.com/1`     |
| `TRELLO_API_KEY`      | Trello API key                                                  |
| `TRELLO_TOKEN`        | Trello API token                                                |
| `TRELLO_WORKSPACE_ID` | Accessible test workspace ID; its Trello name must be non-empty |

The live integration runner verifies that this exact workspace is accessible
and has a name whose trimmed value is non-empty. Other account workspaces and
ordinary pre-existing boards are ignored. Cleanup is restricted to newly
created boards in the configured workspace with the reserved `SQE3 BRD-`,
`SQE3 DDT-`, or `SQE3 TEST-` test prefixes; pre-existing matching boards are
preserved. Cleanup and the final verification retry transient network/socket
failures a bounded number of times.

Use protected/masked GitLab CI variables for any future live integration
checks. The default unit and smoke tests only verify local client setup and
make no network requests.

## Postman/Newman collection

The Postman collection requires all three credentials above. Newman does not
load `.env` automatically, so load it into the shell and pass the values as
runtime variables:

```sh
set -a
. ./.env
set +a
newman run collections/trello-api-sqe3-group2.postman_collection.json \
  --env-var "TRELLO_API_KEY=$TRELLO_API_KEY" \
  --env-var "TRELLO_TOKEN=$TRELLO_TOKEN" \
  --env-var "TRELLO_WORKSPACE_ID=$TRELLO_WORKSPACE_ID" \
  --reporters cli
```

The collection also accepts these values through Newman environment/global
variables. It fails before sending requests if a credential is missing or
still a placeholder. It snapshots the target workspace's boards and the
member's workspaces, confines created boards to `TRELLO_WORKSPACE_ID`, removes
each test's fixtures, and checks at final teardown that the original board and
workspace IDs are unchanged. Individual test folders can be run with
`--folder Cards`, `--folder Boards`, `--folder Labels`, or
`--folder Checklists`; each test case creates and removes its own fixtures.

## Team and module ownership

| Team member      | GitLab                                                             | Module / responsibility   |
| ---------------- | ------------------------------------------------------------------ | ------------------------- |
| Alejandro Botina | [@CodeWithBotinaOficial](https://gitlab.com/CodeWithBotinaOficial) | Labels; architecture lead |
| Catalina Tela    | [@CatalinaTela](https://gitlab.com/CatalinaTela)                   | Cards                     |
| Laura Figueredo  | [@lau.figueredo](https://gitlab.com/lau.figueredo)                 | Checklists                |
| Rodys Rodriguez  | [@RERSDEV](https://gitlab.com/RERSDEV)                             | Boards                    |

Module owners coordinate cross-module changes and use only the workspace
explicitly configured for authorized live testing.

## Git and review workflow

- `main` is the protected production and release branch. Direct pushes are
  blocked; changes are merged through a Merge Request requiring two approvals.
- `laboratory#` (for example, `laboratory3`) is the weekly laboratory
  integration branch. Team members merge reviewed individual work into the
  current laboratory branch.
- Individual feature branches must follow
  `<firstletteroffirstname><lastname>/feature/<descriptive-activity-name>`.
  Examples: `abotina/feature/firstAPItests`,
  `lfigueredo/feature/checklists-api`,
  `rrodriguez/feature/boards-api`, and
  `ctela/feature/cards-api`.
- Branch from the current `laboratory#` branch and open a Merge Request back to
  it. Link the GitLab issue and include verification evidence. Promote a
  validated weekly release from the laboratory branch to `main` through a
  protected Merge Request.
- Run `make check` before requesting review. CI also runs lint, format checks,
  Jest tests, JUnit results, and coverage reporting.
- Use Conventional Commit prefixes such as `feat:`, `fix:`, `test:`, `docs:`,
  `chore:`, and `refactor:`.

See [docs/BRANCHING_STRATEGY.md](docs/BRANCHING_STRATEGY.md) and the GitLab
Merge Request template for the detailed process.

See the [test execution guide](docs/TEST_EXECUTION_GUIDE.md) for tag filters,
combined selections, exclusions, direct Jest commands, and Make targets.

## Coding standards

- JavaScript filenames use camelCase, including tests (for example,
  `trelloClient.js` and `cards.test.js`).
- Variables and function names use camelCase; functions should use descriptive,
  verb-first names. Classes may use PascalCase.
- Constants may use camelCase or `UPPER_CASE`.
- ESLint enforces filename and identifier naming, unused-variable checks, and
  no direct console output in application code. Use the structured logger in
  `src/utils/logger.js`; tests may spy on console methods when verifying logger
  behavior.
- Prettier handles formatting. Runner caches, generated reports, and dependency
  lockfiles are excluded from formatting checks.
