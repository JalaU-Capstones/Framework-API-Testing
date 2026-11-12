# Branching Strategy

## Branches

- `main` is the protected production and release branch. Direct pushes are
  prohibited. Changes are promoted through reviewed Merge Requests.
- `laboratory#` is the weekly laboratory integration branch. For example,
  `laboratory3` is the integration branch for laboratory 3. Team members merge
  reviewed individual work into the active laboratory branch.
- Individual feature branches use this exact format:
  `<firstletteroffirstname><lastname>/feature/<descriptive-activity-name>`.
  Examples:
  - `abotina/feature/firstAPItests`
  - `ctela/feature/cards-api`
  - `lfigueredo/feature/checklists-api`
  - `rrodriguez/feature/boards-api`

The `develop` branch is retired and must not be created, restored, or used. The
GitLab default branch is `main`.

## Workflow

1. Start an individual feature branch from the current `laboratory#` branch.
2. Keep the branch focused on one activity and use the required naming format.
3. Open a Merge Request from the feature branch into the active laboratory
   branch. Link the issue and provide test evidence.
4. Merge after review and all required quality checks pass.
5. Promote a validated weekly release from the laboratory branch to `main`
   through a protected Merge Request with the required approvals.
6. Never push directly to `main`. Keep `main` and the active laboratory branch
   synchronized through reviewed Merge Requests.

## Related standards

See [Coding Conventions](CODING_CONVENTIONS.md) and
[Commit Conventions](COMMIT_CONVENTIONS.md) for source naming, test
descriptions, and commit message requirements.
