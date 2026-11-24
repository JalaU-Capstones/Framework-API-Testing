# ADR-002: Persistent Execution Logs and Reporting

## Status

Accepted.

## Context

The existing `src/utils/logger.js` creates structured entries and writes JSON
to a supplied logger. It does not persist records or produce reports. Jest
workers may run suites concurrently, so logging must not depend on a shared
file offset or an uncoordinated database writer.

## Decision

Adopt append-only JSON Lines (JSONL) records for persistent execution logs.

Every entry is one JSON object on one line. Required fields are:

- `timestamp`
- `runId`
- `workerId`
- `level`
- `event`
- `testCaseId`
- `details`

Jest global setup creates a unique run identifier and log file under
`reports/logs/`. Every worker appends complete JSON objects to that run file;
each append uses append-only file semantics and never rewrites earlier
records. The Jest reporter writes `run.started`, suite and test outcomes, and
`run.completed` records before generating the report.

Sensitive values must not be logged. Authentication credentials, environment
secrets, authorization headers, API keys, tokens, and secret-bearing request
or response bodies and parameters are redacted before serialization. The
logger supports `debug`, `info`, `warn`, and `error` levels; invalid levels
are rejected.

Reporting is a separate read-only pipeline. A reporter parses completed JSONL
files, validates the entry shape, and aggregates:

- run status and duration
- suite and test counts
- pass and failure counts
- errors grouped by event and test case
- hook start and completion lifecycle records

JSON remains the canonical machine-readable report. HTML or other formats may
be added by report adapters and must not alter JSONL storage.

The reporter writes `<runId>.json` and `<runId>.md` under `reports/summary/`.
Retention applies only to completed runs. `TEST_LOG_MAX_AGE_DAYS` and
`TEST_LOG_MAX_RETAINED_RUNS` configure the defaults of 30 days and 20 runs;
`TEST_LOG_DIRECTORY` and `TEST_REPORT_DIRECTORY` override output locations.
Retention values must be non-negative integers.

Generated log and report directories are disposable and must be ignored by
Git. Retention is configurable by run count and age, with cleanup only for
closed runs.

## Conventions

- Use `debug` for diagnostic details, `info` for normal lifecycle and request
  outcomes, `warn` for recoverable conditions, and `error` for failed
  operations and test outcomes.
- Use lower-case dot-separated event names. Resource actions follow
  `<domain>.<action>`, such as `request.completed` or `test.failed`;
  lifecycle transitions follow `<lifecycle>.<state>`, such as `run.started`,
  `suite.completed`, and `hook.failed`.
- Use `testCaseId` for one test name or stable test identifier.
- Put expected or unexpected objects under `details`; do not embed free-form
  JSON in another JSON string.
- Emit hook lifecycle events before and after an operation.
- Do not log request parameters, request bodies, response bodies, or
  authorization headers. The sanitizer redacts secret-bearing containers and
  credential-shaped values before either file or console output.
- Keep logging utilities outside resource assertion code.

## Consequences

Positive:

- Operators can read raw records while report tools consume JSON.
- Parallel Jest processes do not contend for SQLite locks.
- Report generation can evolve independently of execution logging.
- Run, worker, suite, and test metadata support later filtering.

Trade-offs:

- Cross-run SQL analytics require an additional importer.
- Partial runs can be distinguished by run completion metadata.
- A report parser must handle malformed or interrupted JSONL records explicitly.
