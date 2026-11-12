# Branching Strategy

## Branches

- **`main`** — protected production/release branch. Merge Requests targeting
  `main` require at least two approvals. Direct pushes are not allowed; changes
  must be reviewed and merged through a Merge Request.
- **`develop`** — integration branch for weekly deliverables and the team's
  primary working branch.
- **`feature/*`** — short-lived feature branches for individual modules and
  improvements. Prefer a descriptive suffix, for example
  `feature/cards-create-card`.

## Workflow

1. Branch from `develop` for feature work.
2. Open a Merge Request back to `develop`, link the issue, and provide test
   evidence.
3. Merge only after required reviews and quality checks pass.
4. Promote a validated weekly or release candidate from `develop` to `main`
   with a Merge Request and at least two approvals.

Never push directly to `main`. Keep `main` and `develop` synchronized through
reviewed Merge Requests rather than direct pushes.
