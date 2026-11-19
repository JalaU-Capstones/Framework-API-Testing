# Persistent Logging and Reporting Spike

## Status

Investigation complete. See ADR-002.

## Requirements

The Week 4 logging requirement has three outcomes:

1. Execution events must be captured in a structured and durable form.
2. Reports must be generated from those events after Jest execution.
3. The implementation must remain safe and maintainable in parallel Jest runs.

## Options

| Option                         | Readability                                                  | Queryability                                 | Parallel safety                                                  | Retention                                             | Maintainability                                         |
| ------------------------------ | ------------------------------------------------------------ | -------------------------------------------- | ---------------------------------------------------------------- | ----------------------------------------------------- | ------------------------------------------------------- |
| Rotating text or JSON lines    | High for operators; JSONL is machine-readable                | Medium with line iteration or external tools | Good when each worker writes a process-local or append-only file | Simple rotation and cleanup                           | Low if schemas diverge                                  |
| SQLite database                | Medium; requires a query or report view                      | High with indexed SQL queries                | Moderate if access is serialized or a dedicated writer is used   | Schema and migration cleanup required                 | Medium; storage semantics and migrations add complexity |
| Hybrid JSONL plus report index | High in raw logs and high after normalized report generation | High for reporting after aggregation         | Strong with unique run and worker identifiers                    | JSONL retention plus separate report retention policy | Medium; one schema and one report adapter are required  |

## Parallelism analysis

Jest workers can execute suites concurrently. Direct writes to one SQLite
database are possible but introduce locking, writer coordination, migration
compatibility, and cleanup concerns. Direct writes to one text file can work
with append-only writes, but a report can observe partial or interleaved
records unless run identity and sequence metadata are captured.

The framework should first write append-only structured JSONL files. It should
use one file per Jest run and include stable fields for run identity, worker
identity, suite, test case, event, timestamp, level, and details. A report
generator should read only completed runs and aggregate records into stable
JSON or HTML reports. This avoids shared database locks and keeps human logs
inspectable.

## Retention and cleanup

Raw logs belong under `reports/logs/` and generated reports under
`reports/summary/`. Git ignores generated reports and logs. Retain raw logs
for a configurable number of days or runs. The cleanup command must run after
report creation and must never remove active run files.

## Recommendation

Use structured JSONL as the execution source and a report generator for
normalized summaries. This hybrid design provides readable records, line-safe
concurrency, future report filtering, and low operational overhead. SQLite
remains a possible future ingestion target if query volume or cross-run
analytics justify an additional component.
