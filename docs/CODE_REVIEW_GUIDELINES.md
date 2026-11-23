# Code Review Guidelines

## Purpose and scope

Code review protects the correctness, reliability, security, and maintainability
of the Trello API testing framework. Review all source, test, configuration, CI,
and documentation changes before merging them into a shared branch.

Reviewers should confirm that a change solves its stated problem, follows the
framework architecture, and includes suitable verification. Reviews should
distinguish blocking defects from non-blocking technical debt.

## Reviewer expectations

Reviewers should check the following:

- Architecture: resource behavior uses the shared `trelloClient`, lifecycle
  hooks, configuration provider, and data factories where appropriate. Keep
  transport and authentication policy centralized.
- HTTP clients: do not use raw `axios` outside `src/api/trelloClient.js` in
  framework or resource code. If a focused negative-authentication test must
  bypass an interceptor, keep the exception isolated and documented, and
  identify a follow-up that preserves the centralized client boundary.
- Test isolation: unit tests mock the shared client and remain offline. Live
  Trello tests belong under `tests/integration/`, require authorized
  credentials and an accessible configured workspace with a non-empty name,
  clean up only run-created test-prefixed resources within that workspace,
  preserve pre-existing data, and do not run in the default CI test job.
- Coverage and behavior: tests verify expected results, relevant error cases,
  and resource cleanup. Avoid relying on real accounts or production data.
- Structure and naming: use camelCase JavaScript filenames and identifiers.
  Keep one test file per resource and test type, grouping HTTP methods with
  `describe` blocks rather than creating files per verb.
- File size: enforce the physical line limits of 200 lines in `src/`, 250 in
  `tests/`, and 150 in top-level `config/`, `utils/`, and `scripts/`.
  Blank lines and comments count. Run `pnpm check:lines`; CI also checks it.
- Security and privacy: do not commit credentials, tokens, or other secrets.
  Use protected and masked CI variables for live integration jobs.
- Quality gates: verify formatting, lint, test structure, line limits, and
  offline coverage with `make check`.

## Blocking criteria

Request changes when any of the following applies:

- A required pipeline or quality gate fails.
- A change exceeds its applicable line limit or violates the enforced
  resource-test structure.
- A behavior change has no appropriate test coverage, or the tests do not
  cover a material correctness or regression risk.
- A change introduces hardcoded secrets, unsafe credential handling, or
  unauthorized calls against live Trello data.
- Framework or resource code bypasses the shared transport and breaks
  centralized authentication, logging, or error-handling behavior.
- A change breaks a core framework abstraction or introduces a regression that
  makes the framework unreliable.

Raw `axios` use in production or resource implementation code is blocking when
it bypasses the shared client. A narrowly scoped test that deliberately sends
invalid authentication may be treated as non-blocking technical debt when the
reason is documented, the behavior is isolated, and it does not weaken the
default transport path.

## Non-blocking technical debt

A merge request may proceed when it is functional, appropriately tested, all
required gates pass, and no correctness or security issue is present, even if a
contained architectural improvement remains.

For each non-blocking item, reviewers should:

1. Label the comment as non-blocking and explain the current limitation.
2. Describe the desired architectural direction or practical follow-up.
3. Keep the exception narrowly scoped and avoid expanding it to other modules.
4. Track larger follow-up work in an issue with an owner when appropriate.

Technical-debt comments do not replace required tests or excuse failing gates,
secrets, or broken framework boundaries.

## Review decisions

Before accepting a merge request, confirm that blocking findings are resolved,
the latest pipeline is green, and the change is within the requested scope.
Record non-blocking observations clearly so authors can distinguish them from
required changes.
