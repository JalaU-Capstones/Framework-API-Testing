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

The logger implementation must create a run directory once and open the active
run file for append writes. Worker-specific metadata may be added at the
Jest setup or test context boundary. Concurrent workers must use process-safe
append operations and must not rewrite earlier records.

Sensitive values must not be logged. Authentication credentials, environment
secrets, authorization headers, and raw secret-bearing configuration are
forbidden. The logger must support `debug`, `info`, `warn`, and `error`
levels. Invalid levels must be rejected.

Reporting is a separate read-only pipeline. A reporter parses completed JSONL
files, validates the entry shape, and aggregates:

- run status and duration
- suite and test counts
- pass and failure counts
- errors grouped by event and test case
- hook start and completion lifecycle records

JSON remains the canonical machine-readable report. HTML or other formats may
be added by report adapters and must not alter JSONL storage.

Generated log and report directories are disposable and must be ignored by
Git. Retention is configurable by run count and age, with cleanup only for
closed runs.

## Conventions

- Use lower-case dot-separated event names, such as `hook.started`,
  `request.completed`, `assertion.failed`, and `dataset.record.failed`.
- Use `testCaseId` for one test name or stable test identifier.
- Put expected or unexpected objects under `details`; do not embed free-form
  JSON in another JSON string.
- Emit hook lifecycle events before and after an operation.
- Log request outcomes without credentials or response bodies containing
  secrets.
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
