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

### Run provenance and bounded retention

Integration suites remain opt-in and never execute in CI. `pnpm
integration:capture` writes their Allure results and a manifest into
`reports/incoming/<run-id>/`; the payload is local and ignored by Git. Offline
Allure runs carry a `run-manifest.json` alongside their result files. Both
manifest forms record `runId`, `producedAt`, commit SHA, branch, source, and
suite (plus the local producer where available).

The report builder validates candidates, selects the newest valid `producedAt`
(using `runId` as a deterministic tie-breaker), and builds from that run only.
Only runs produced in the last 14 days are eligible. Unmanifested and
old-schema legacy payloads are reported and ignored; if no fresh valid
candidate remains, the build fails rather than silently presenting an old
report as current. A
manifested candidate with no result files or malformed JSON also fails with
an actionable diagnostic. The selected run's label appears in the Allure
report title, and its provenance is written to `public/run-manifest.json` and
the visible report banner. Supplying an integration candidate to a Pages build
makes that run eligible without enabling live integration execution in CI.

Generated result trees, logs, summaries, and `public/` are not committed.
GitLab job artifacts provide compressed, pipeline-linked transfer and have a
one-week expiry in the current pipeline. Pages serves the latest successful
deployment but is not a run-history archive. A future durable ingestion
service can use the Generic Package Registry, which requires scoped
read/write credentials and lifecycle cleanup, or external object storage,
which additionally requires bucket permissions, lifecycle rules, and ongoing
storage/egress management. Neither is justified at current scale.

The previously tracked Allure payloads across the
`2026-11-29-22-17-40-integration` and `2026-11-30-00-09-11-integration`
batches (620 generated files) are removed from the current tree while
preserving the local working copies. Git history before this change still
contains those objects until repository garbage collection; the payloads will
not be copied forward into subsequent commits.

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

**GitLab Generic Package Registry.** Deferred because it needs a scoped token,
upload/download jobs, lifecycle cleanup, and durable storage for a project
that currently needs only the latest report. It is the preferred next option
if integration runs need retention beyond a local capture and Pages
deployment.

**External object storage.** Deferred because it adds credential rotation,
bucket policy, lifecycle configuration, monitoring, and storage/egress cost
without a current durability requirement.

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
- Run payloads and Pages output no longer add generated JSON or attachments
  to Git history; manifests preserve run provenance.
- Local integration capture remains opt-in, and Pages resolves a candidate by
  metadata without a hard-coded run directory.
- CI job artifacts expire after one week; Pages exposes the latest successful
  deployment rather than an unbounded history.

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
- Integration results supplied to a Pages build are not retained as a
  durable archive. A package registry or object-storage workflow remains a
  follow-up if durable history becomes necessary.
- Suites without tags are invisible to every filter. The logger suite and
  generated integration dataset suites were untagged in earlier runs and have
  since been tagged;
  `scripts/checkTestStructure.js` still does not enforce the convention, so a
  future untagged suite could regress without a structural-check failure.
- Pages sites on GitLab.com are publicly readable unless Pages Access Control
  is enabled. The report must never contain credentials, workspace identifiers
  or live response bodies.
