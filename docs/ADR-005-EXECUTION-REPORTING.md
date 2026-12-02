# ADR-005: Execution Reporting with Allure and GitLab Pages Publication

## Status

Accepted. Extends [ADR-002](ADR-002-PERSISTENT-LOGGING.md).

## Context

ADR-002 established structured JSONL logs and normalized JSON and Markdown run
summaries under `reports/`. Those artifacts are machine-readable and local to
a clone. A maintainer or stakeholder who does not clone the repository has no
way to read a run result, and the Markdown summary is not rendered anywhere.

Week 5 adds three further needs. Results must be filterable by the tag
dimensions the suites already carry, `type`, `area`, `importance` and `suite`.
A local report UI must exist before anything is published. Integration results
are produced outside CI, because runners are limited and live suites need
Trello credentials, yet they must still reach the published report.

The [execution reporting spike](SPIKE_EXECUTION_REPORTING.md) compared
xunit-viewer, Allure Report 3, MkDocs and junit2html against those needs, and
tested the two leading candidates against the repository's own output.

## Decision

Generate the published report with Allure Report 3, map the repository's tags
onto Allure labels, and publish the generated directory to GitLab Pages.

### Report generation

Install `allure-jest` and the Node.js `allure` command-line tool as
development dependencies. Allure Report 3 is Node.js-based, so the project
gains no new language runtime.

### Jest configuration

Leave `jest.config.js` unchanged. Add `jest.allure.config.js`, which extends
it and overrides only the environment:

```js
const base = require('./jest.config');

module.exports = {
  ...base,
  collectCoverage: false,
  testEnvironment: 'allure-jest/node',
  testEnvironmentOptions: { resultsDir: 'allure-results' },
};
```

`pnpm test`, `pnpm test:coverage` and the CI job keep the standard Node
environment, so the Allure run is additive. The full offline suite was
executed under `allure-jest/node` during the spike: 35 suites and 237 tests
passed without changes to test code.

### Tag mapping

`allure-jest` records the tagged `describe` title in the `parentSuite` label
and produces no labels for the individual tags. A mapping step runs between
the test run and report generation. It reads the `[key:value]` tags from the
suite title and writes them as Allure labels:

| Repository tag      | Allure labels                                |
| ------------------- | -------------------------------------------- |
| `[area:cards]`      | `tag: area:cards`, `feature: cards`          |
| `[type:unit]`       | `tag: type:unit`, `epic: unit`               |
| `[importance:high]` | `tag: importance:high`, `severity: critical` |
| `[suite:crud]`      | `tag: suite:crud`                            |

`importance` maps to Allure severities as critical to blocker, high to
critical, medium to normal, and low to minor. After the mapping, all four
dimensions appear in the report's `Tags` filter and `importance` also drives
the native `Severity` filter.

The mapping uses the same `[key:value]` parsing rule as
`scripts/runTaggedTests.js`, so the two stay consistent.

### Grouping by team and area

`area` is the application area. The owner for each area is already recorded in
the team organization table of
[`SPIKE_AND_ADR_ARCHITECTURE.md`](SPIKE_AND_ADR_ARCHITECTURE.md), so team
grouping is a lookup from the `area` label and needs no new metadata in the
tests.

### Local report UI

`allure generate` writes a static directory and `allure open` serves it
locally. Reviewers inspect the report before anything is published.

### Integration results

Integration suites are never executed by the pipeline. Whoever runs them
locally commits the resulting Allure results into `reports/incoming/`, under a
directory named for the run. Git history is the provenance record: it carries
the author, the date and the commit the results belong to. The pipeline copies
`reports/incoming/` into `allure-results` before generating the report, so
offline and integration results are aggregated into one report.

### Publication

A `pages` job generates the report and exposes it as `public/`. It runs on
`main` and `laboratory#` branches only, so merge request pipelines do not
overwrite the published site.

## Alternatives considered

**xunit-viewer.** Renders the existing `reports/junit.xml` into one
self-contained HTML file with a search box. Rejected because its filters cover
test status only, the tags are reachable only as free text, and a run against
the current `reports/junit.xml` reported 236 tests where the file declares 237. It remains the fastest fallback if the Allure integration proves
unstable, since it needs no changes to the framework.

**MkDocs.** A static site generator that turns Markdown into a documentation
site. Rejected as the report tool because it has documentation search rather
than test filters and no notion of a run, a status or a tag. It stays a
reasonable option for publishing the surrounding documentation.

**junit2html.** Produces a self-contained HTML file from JUnit XML with failed
tests first. Rejected for the same reason as xunit-viewer, with no filtering
at all.

**Allure Report 2.** Rejected because it is Java-based and would add a JRE
requirement to CI and to every contributor machine. Allure 3 is the current
default and is distributed on npm.

**Uploading external results through the package registry API.** Rejected for
now because it needs a token and an extra pipeline job, while a four-person
project gets the same auditability from Git history. It is the natural
upgrade if committed result files become noisy.

## Consequences

Positive consequences:

- All four tag dimensions become filters in the published report, which is the
  Week 5 requirement that no other candidate satisfied.
- Allure adds run history, flaky and retried test tracking, and quality gates,
  which the existing summaries do not provide.
- `jest.config.js` and the CI test job are untouched, so the offline gate
  behaves exactly as before.
- The JSONL and summary pipeline from ADR-002 is unchanged and keeps working
  in parallel.
- Integration results carry provenance without credentials or extra
  infrastructure.

Trade-offs:

- The tag mapping is project-specific code that must stay in step with the
  naming convention. A change to the tag format breaks the filters silently.
- `allure-jest` is a test environment rather than a reporter, so it
  participates in execution. Upgrades need the full suite re-run before they
  are accepted.
- Allure's tag filtering is thinly documented and should be re-verified on
  version upgrades.
- The generated report measured 11 MB for 237 tests. Report size needs
  watching as history accumulates.
- Committed integration results add repository noise and depend on a manual
  step by whoever runs the live suite.
- Suites without tags are invisible to every filter. The logger suite and
  generated integration dataset suites were untagged in earlier runs and have
  since been tagged;
  `scripts/checkTestStructure.js` still does not enforce the convention, so a
  future untagged suite could regress without a structural-check failure.
- Pages sites on GitLab.com are publicly readable unless Pages Access Control
  is enabled. The report must never contain credentials, workspace identifiers
  or live response bodies.
