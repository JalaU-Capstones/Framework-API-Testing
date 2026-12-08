# Execution Reporting and Publication Spike

## Status

Investigation complete. See ADR-005.

## Requirements

The Week 5 reporting requirement has five outcomes:

1. Execution results must be readable by maintainers and stakeholders who do
   not clone the repository.
2. Results must be filterable by the tag dimensions this repository already
   uses: `type`, `area`, `importance`, and `suite`.
3. A local report UI must be available to reviewers before publication.
4. The report must be publishable to GitLab Pages as static content.
5. Integration results produced outside CI must be ingested and aggregated
   with pipeline output, without adding live integration execution to the
   pipeline.

## What already exists

The framework does not need new instrumentation. Three sources are already
produced on every run:

| Source                 | Produced by                                           | Contents                             |
| ---------------------- | ----------------------------------------------------- | ------------------------------------ |
| `reports/logs/*.jsonl` | `src/utils/logger.js`, `src/utils/jestLogReporter.js` | One structured record per event      |
| `reports/summary/*`    | `src/utils/logReport.js`                              | Normalized JSON and Markdown per run |
| `reports/junit.xml`    | `jest-junit`                                          | JUnit XML for the whole run          |

Both the JSONL `testCaseId` and the JUnit `classname` already carry the tag
prefix, because the tags live in the `describe` titles:

```text
[type:unit][area:api][importance:high][suite:regression] Transient request retry > Should retry a socket hang up with bounded attempts
```

`scripts/runTaggedTests.js` already parses these tags to decide which tests to
run, so the parsing rule is established in the repository.

The owner-to-area mapping is also already documented, in the team organization
table of [`SPIKE_AND_ADR_ARCHITECTURE.md`](SPIKE_AND_ADR_ARCHITECTURE.md).
Grouping results by team therefore needs no new metadata.

Tag inventory measured on a full offline run of 237 tests in 35 suites:

| Dimension    | Values observed                                                                                                                                   |
| ------------ | ------------------------------------------------------------------------------------------------------------------------------------------------- |
| `type`       | unit 237                                                                                                                                          |
| `area`       | api 61, datasets 41, lifecycle 25, utils 25, context 18, hooks 14, logging 13, cards 13, config 11, labels 7, singleton 6, boards 2, checklists 1 |
| `importance` | high 134, medium 66, critical 30, low 7                                                                                                           |
| `suite`      | regression 231, cleanup 32, crud 23, lifecycle 20, negative 15, smoke 6                                                                           |

Two of the 237 tests carry no tags at all. They belong to the `Logger
utilities` suite in `tests/utils/logger.test.js`, whose `describe` title lost
its tag prefix. The naming convention requires every suite to inherit a
`type`, an `area`, and an `importance` tag, and `scripts/checkTestStructure.js`
does not currently enforce it. Those two tests cannot be filtered by any
dimension until the suite is retagged.

## Options

| Option          | Input                               | Tag filtering                                             | Extra runtime | Run history                       | Integration effort                        |
| --------------- | ----------------------------------- | --------------------------------------------------------- | ------------- | --------------------------------- | ----------------------------------------- |
| xunit-viewer    | `reports/junit.xml`, already exists | No. Status only: passed, error, failure, skipped, unknown | None          | None                              | One command                               |
| Allure Report 3 | `allure-results`, needs an adapter  | Yes, through labels, after mapping the tags               | None (Node)   | Yes, by carrying a history folder | Jest environment change plus a tag mapper |
| MkDocs          | Markdown                            | No. It has documentation search, not test filters         | Python        | None                              | Site configuration and navigation         |
| junit2html      | `reports/junit.xml`                 | No                                                        | Go or Python  | None                              | One command                               |

## Tag filtering analysis

This requirement decides the outcome, so each candidate was tested rather than
assessed from documentation.

**xunit-viewer** renders `reports/junit.xml` into a single self-contained HTML
file with a search box and status filters. Its documented URL filter
parameters are `passed`, `error`, `failure`, `skipped` and `unknown`, all of
which describe test status. The tags are reachable only as free text through
the search box, which is a text match and not a filter facet. A run of the
current `reports/junit.xml` also reported 236 tests where the XML declares
237, so its counting cannot be relied on for reporting figures.

**Allure Report 3** stores results as labels and exposes `Severity` and `Tags`
filters in its interface. Out of the box it does not produce those labels from
this repository's convention: `allure-jest` records the tagged `describe`
title in the `parentSuite` label and nothing else, which leaves the tags as
text, exactly like xunit-viewer.

The gap is closed by a mapping step that reads the tags from the suite title
and writes them as Allure labels before the report is generated:

| Repository tag      | Allure label                                    |
| ------------------- | ----------------------------------------------- |
| `[area:cards]`      | `tag: area:cards` and `feature: cards`          |
| `[type:unit]`       | `tag: type:unit` and `epic: unit`               |
| `[importance:high]` | `tag: importance:high` and `severity: critical` |
| `[suite:crud]`      | `tag: suite:crud`                               |

With that step, all four dimensions appear in the report's `Tags` filter and
`importance` additionally drives the native `Severity` filter.

Allure's tag filtering has a documentation history worth recording: a 2025
discussion in the Allure repository answers that tag filtering is not
available, and the maintainer later clarifies that the feature had been merged
into Allure 2 but was never documented. It is visible in the Allure 3
interface, but the feature is thinly documented and should be re-verified on
version upgrades.

## Runtime analysis

Allure Report 2 is Java-based and would require a JRE in CI and on every
contributor machine. Allure Report 3 is Node.js-based and is now the default;
the `allure` command-line tool is published on npm. The project therefore
gains no new language runtime.

## Jest integration analysis

`allure-jest` is not a Jest reporter. A reporter is passive: Jest hands it the
results after a suite finishes, and it cannot affect execution. `allure-jest`
is a test environment, which wraps the execution of every test file so it can
record steps and attachments while tests run. Changing
`testEnvironment: 'node'` therefore affects all 35 suites at once, and this
repository has code that interacts with the environment, including
`jest.replaceProperty(process, 'env', …)` in `tests/utils/logger.test.js` and
the shared `tests/utils/testLifecycle.js` loaded through `setupFilesAfterEach`.

The full offline suite was executed under `allure-jest/node` to measure the
risk: 35 suites and 237 tests passed, with no change to test code.

The risk is reduced further by leaving `jest.config.js` untouched and adding a
separate `jest.allure.config.js` that extends it. The default `pnpm test` and
the CI job keep the standard Node environment.

## Bounded storage and provenance options

Integration suites must remain opt-in and local because runners are limited
and live suites need Trello credentials. Generated JSON and attachments must
not become Git history. A run manifest now records `runId`, `producedAt`,
`commit`, `branch`, `source`, and `suite`; the report builder validates these
fields and selects the newest valid candidate using its metadata rather than a
timestamp embedded in code or a directory name.

| Option                            | Retention and traceability                                                                                                         | Permissions and operational cost                                                                                                 | Assessment                                                                                                                          |
| --------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------- |
| Compressed GitLab job artifacts   | Pipeline/job provenance; configurable `expire_in`; runner produces an artifact archive                                             | CI job token for same-project jobs; low setup and storage cost                                                                   | Chosen for pipeline outputs and short-lived transfer. One-week expiry is the current limit; it is not an archive.                   |
| Selective local/history retention | Keep a bounded latest pointer and run manifest, or keep ignored local run directories; no generated payload enters new commits     | No credentials or hosted storage; contributors manage local disk                                                                 | Chosen for local integration capture. The latest candidate is resolved from manifests; local payloads under `reports/` are ignored. |
| GitLab Package Registry           | Versioned package can retain a run independently of a pipeline; traceability comes from package metadata and the embedded manifest | Requires a job/deploy token with package write/read access and lifecycle cleanup; adds upload/download jobs and registry storage | Viable next step if integration runs need durable retention. Package cleanup policies and access controls must be configured.       |
| External object storage           | Object versioning and lifecycle rules can retain compressed runs by policy                                                         | Requires managed credentials, bucket permissions, lifecycle policy, monitoring, and recurring storage/egress cost                | Most flexible but unnecessary for the current project size. Never put credentials or live response bodies in public Pages.          |

GitLab's `artifacts:expire_in` bounds pipeline artifact retention (currently
one week for test and Pages artifacts). Pages publishes the latest successful
static report; the current deployment is not a historical archive. The
generated report carries the same run label and a `run-manifest.json` with
run ID, timestamp, commit, branch, and source. The build rejects missing,
empty, or malformed manifested candidates, ignores legacy unmanifested or
old-schema payloads with an explicit warning, and will not select a run older
than 14 days. If no fresh valid candidate remains, it fails rather than
quietly using a previous report. A captured integration run is stored locally under
`reports/incoming/<run-id>/`; when deliberately supplied to a Pages build,
the resolver treats it as a candidate. The integration suite is not added to
CI.

The existing tracked `reports/incoming/2026-11-29-22-17-40-integration/`
payload is removed from the current Git tree. `git rm --cached` preserves the
local working copy during migration; subsequent generated result trees are
ignored. Earlier commits still contain the former payload until GitLab's
repository retention/garbage-collection policy removes unreachable objects.

### Incremental roadmap

1. **This change:** stop committing run payloads, validate provenance, select
   the latest valid run, and keep pipeline artifacts bounded to one week.
2. **Measured compression:** capture uncompressed and compressed bytes for
   representative Allure runs; enable more aggressive artifact compression
   only if it reduces transfer/storage by at least 20% without making report
   generation more than 10% slower.
3. **Automated pruning:** if ignored local report directories exceed 10 runs
   or 500 MB, add a tested retention command that preserves the latest run and
   provenance manifest.
4. **Durable integration ingestion:** if stakeholders require more than the
   current local/latest-report workflow, pilot the Generic Package Registry
   with one run, a short-lived scoped token, package lifecycle cleanup, and a
   pipeline download step. Consider object storage only if package retention
   or access controls prove insufficient.

## Publication analysis

GitLab Pages requires a job named `pages` that exposes a `public/` directory
as an artifact. Allure's generated report is a static directory, so it can be
copied into `public/` without further tooling. The report measured 11 MB for a
237-test run, which is within normal artifact sizes but should be watched as
history accumulates.

Pages sites on GitLab.com are publicly readable unless Pages Access Control is
enabled for the project. The report contains test names, counts, durations and
tags only. It must never contain credentials, workspace identifiers or live
response bodies.

## Investigation result

Only Allure Report 3 satisfies the filtering requirement, and only after the
repository's tags are mapped onto Allure labels. xunit-viewer is the fastest
path to a published report and was verified working against the existing
`reports/junit.xml`, but it filters by status and miscounts the run. MkDocs
serves the documentation around the report, not the report itself.

See [ADR-005](ADR-005-EXECUTION-REPORTING.md).
