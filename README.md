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

Requirements: Node.js 20 or newer and pnpm 9 or newer. The repository pins
pnpm in `package.json`; Corepack can provision the matching version.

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

| Command                                | Purpose                                            |
| -------------------------------------- | -------------------------------------------------- |
| `pnpm test` / `make test`              | Run offline Jest tests serially                    |
| `pnpm test:coverage` / `make test-cov` | Run offline tests and create coverage reports      |
| `pnpm test:integration`                | Run opt-in live tests; requires Trello credentials |
| `pnpm lint` / `make lint`              | Check JavaScript with ESLint                       |
| `pnpm lint:fix`                        | Automatically fix supported lint findings          |
| `pnpm format` / `make format`          | Format project files with Prettier                 |
| `pnpm format:check`                    | Check formatting without modifying files           |
| `make check`                           | Run lint and tests                                 |
| `make help`                            | List Make targets                                  |

## Docker

Docker Engine and the Compose plugin are required. The optional `.env` file is
loaded when present; API credentials are not required for offline smoke tests.

```sh
docker compose build
docker compose run --rm api-tests
docker compose run --rm lint
```

Test coverage is written to `coverage/` on the host. Equivalent shortcuts are
`make docker-build`, `make docker-test`, and `make docker-lint`.

## Architecture

```text
.
|-- .gitlab/
|   |-- dependabot.yml
|   `-- merge_request_templates/
|-- collections/                 # Versioned Postman source collection
|-- config/                      # Workspace and test configuration
|-- docs/                        # Architecture and team conventions
|-- src/
|   |-- api/
|   |   `-- trelloClient.js      # Shared Axios client and auth parameters
|   |-- config/
|   |   `-- configuration.js    # Environment-backed configuration provider
|   |-- hooks/                   # Shared resource lifecycle hooks
|   `-- utils/
|       |-- logger.js
|       `-- testDataFactory.js
|-- tests/
|   |-- boards/
|   |-- cards/
|   |-- checklists/
|   |-- hooks/
|   |-- labels/
|   |-- utils/
|   `-- smoke.test.js
|-- jest.config.js
|-- .gitlab-ci.yml
|-- Dockerfile
|-- docker-compose.yml
|-- LICENSE
|-- Makefile
|-- package.json
|-- pnpm-lock.yaml
`-- pnpm-workspace.yaml
```

Architecture and team references:

- [Architecture Spike and ADR-001](docs/SPIKE_AND_ADR_ARCHITECTURE.md)
- [Design Patterns](docs/DESIGN_PATTERNS.md)
- [Coding Conventions](docs/CODING_CONVENTIONS.md)
- [Code Review Guidelines](docs/CODE_REVIEW_GUIDELINES.md)
- [Testing Strategy](docs/TESTING_STRATEGY.md)
- [Commit Conventions](docs/COMMIT_CONVENTIONS.md)
- [Framework Hooks Guide](docs/FRAMEWORK_HOOKS_GUIDE.md)
- [Branching Strategy](docs/BRANCHING_STRATEGY.md)

## Environment variables

| Variable              | Description                                                 |
| --------------------- | ----------------------------------------------------------- |
| `TRELLO_BASE_URL`     | Trello API base URL; defaults to `https://api.trello.com/1` |
| `TRELLO_API_KEY`      | Trello API key                                              |
| `TRELLO_TOKEN`        | Trello API token                                            |
| `TRELLO_WORKSPACE_ID` | Authorized test workspace identifier                        |

Use protected/masked GitLab CI variables for any future live integration
checks. The current smoke tests only verify local client setup and make no
network requests.

## Team and module ownership

| Team member      | GitLab                                                             | Module / responsibility   |
| ---------------- | ------------------------------------------------------------------ | ------------------------- |
| Alejandro Botina | [@CodeWithBotinaOficial](https://gitlab.com/CodeWithBotinaOficial) | Labels; architecture lead |
| Catalina Tela    | [@CatalinaTela](https://gitlab.com/CatalinaTela)                   | Cards                     |
| Laura Figueredo  | [@lau.figueredo](https://gitlab.com/lau.figueredo)                 | Checklists                |
| Rodys Rodriguez  | [@RERSDEV](https://gitlab.com/RERSDEV)                             | Boards                    |

Module owners coordinate cross-module changes and help maintain test-data
setup and cleanup in the shared Trello `Grupo 2` workspace.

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
