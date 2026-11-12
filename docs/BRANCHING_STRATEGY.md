# Branching Strategy

## Branches

- **`main`** — protected production and release branch. Direct pushes are
  blocked. Merge Requests require two approvals and successful quality checks.
- **`laboratory#`** — weekly laboratory integration branch where team members
  merge their individual work. The current branch is **`laboratory3`**.
- **Individual feature branches** — short-lived branches named
  `<firstletteroffirstname><lastname>/feature/<descriptive-activity-name>`.
  Examples: `abotina/feature/firstAPItests`,
  `lfigueredo/feature/checklists-api`,
  `rrodriguez/feature/boards-api`, and `ctela/feature/cards-api`.

The `develop` branch is retired and must not be recreated. The GitLab default
branch is `main`.

## Workflow

1. Branch from the current `laboratory#` branch for individual feature work.
2. Open a Merge Request from the individual branch into the current laboratory
   branch; link the issue and provide test evidence.
3. Merge only after review and quality checks pass.
4. Promote a validated weekly release from `laboratory#` to `main` through a
   Merge Request with at least two approvals.

Never push directly to `main`. Keep `main` and the current laboratory branch
synchronized through reviewed Merge Requests rather than direct pushes.

## Naming and code conventions

- JavaScript source and test filenames use camelCase, such as `trelloClient.js`
  and `cards.test.js`.
- Variables and functions use camelCase; functions use descriptive, verb-first
  names. Classes may use PascalCase.
- Constants may use camelCase or `UPPER_CASE`.
- ESLint enforces filename and identifier naming, strict unused-variable
  checks, and prohibits direct console output in application code. Application
  logging goes through the structured logger; tests may spy on console methods
  to verify logger behavior.
- Prettier formatting checks exclude dependency lockfiles, caches, and
  generated reports.
