# Commit Conventions

Use Conventional Commits with a required type, scope, and concise description:

```text
<type>(<scope>): <description>
```

Use a lowercase type and scope. Write the description in the imperative mood,
start with a lowercase verb, and omit the final period.

## Allowed types

| Type       | Use                                                      |
| ---------- | -------------------------------------------------------- |
| `feat`     | Add user-visible or framework functionality.             |
| `fix`      | Correct a defect.                                        |
| `docs`     | Add or update documentation.                             |
| `style`    | Make formatting-only changes without changing behavior.  |
| `refactor` | Restructure code without changing behavior.              |
| `test`     | Add or update tests.                                     |
| `chore`    | Maintain tooling or repository metadata.                 |
| `build`    | Change build or dependency configuration.                |
| `ci`       | Change continuous integration or delivery configuration. |

## Valid and invalid examples

| Valid                                                 | Invalid                                 | Reason                                           |
| ----------------------------------------------------- | --------------------------------------- | ------------------------------------------------ |
| `feat(hooks): add reusable board cleanup`             | `feature(hooks): add board cleanup`     | `feature` is not an allowed type.                |
| `fix(api): preserve caller query parameters`          | `fix: preserve caller query parameters` | Scope is required.                               |
| `docs(adr): record the layered architecture decision` | `docs(adr): updates`                    | The description is not specific.                 |
| `test(hooks): cover cleanup failures`                 | `Test(hooks): cover cleanup failures`   | The type must be lowercase.                      |
| `refactor(client): centralize auth configuration`     | `refactor(client): Refactored client.`  | Use an imperative description without a period.  |
| `ci(pipeline): run coverage checks`                   | `add pipeline coverage`                 | The message does not use the required structure. |

Commits must contain only changes relevant to the stated scope. Never include
credentials, access tokens, or other secrets in a commit.

## Lab 7 history audit and co-author policy

Audited accessible local and remote refs, including `laboratory7`, other
`laboratory#` branches, and `main`. The audit found 23 unique commits in
accessible history containing `Co-authored-by:` trailers. No shared or
protected history was rewritten or force-pushed.

Every new commit must avoid prohibited co-author trailers. The
`.husky/commit-msg` hook rejects any message line matching
`^Co-authored-by:` case-insensitively.
