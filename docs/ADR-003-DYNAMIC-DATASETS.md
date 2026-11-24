# ADR-003: Dynamic JSON and CSV Datasets

## Status

Accepted.

## Context

Manual static fixtures are useful, but they can miss boundary values and
combinations. Week 4 requires dynamic datasets while preserving deterministic,
offline, and reviewable tests. The framework also needs explicit status,
schema, and business-rule expectations for every record.

## Decision

Use a layered dataset strategy:

- Deterministic local factories generate valid and intentionally invalid
  records with optional seeded randomness.
- Reviewed JSON or CSV fixtures hold stable business scenarios and are
  committed only after validation.
- Parameterized Jest tests cover named branch and boundary matrices.
- Controlled GenAI may draft candidate records, but no candidate becomes a
  test record until reviewed, normalized, and independently validated.

Dataset loading belongs in `src/utils/` or a dedicated data module. Loading
must convert JSON and CSV files to the same normalized record shape. CSV
parsing must be explicit for strings, booleans, numbers, arrays, and null
values rather than relying on ambiguous JavaScript coercion.

Every normalized record must contain:

- `caseId`
- `payload`
- `expectedStatus`
- `expectedSchema`
- `businessRules`

`expectedSchema` is the field and type contract for the response. It may be a
lightweight framework object or an existing schema library selected in the
implementation workstream. `businessRules` is a list of named assertions or a
testable rule object. Both fields are required, even when an empty array or
schema is valid.

The suite must execute one independent Jest case per record. For each record:

1. Create required preconditions.
2. Bind test context variables for the record and run.
3. Perform the API operation.
4. Assert the exact or documented HTTP status.
5. Assert the response schema.
6. Assert every declared business rule.
7. Perform cleanup even if the assertion fails.

Invalid cases assert the behavior Trello actually returns without weakening
other field validation. For example, `CARD-JSON-13` expects status 400 and the
JSON `message` and `error` values `invalid date` and `ERROR`; Trello does not
include the literal field name `due` in that error.

Mocked unit suites remain deterministic and never call Trello. Live suites
remain opt-in and use disposable resources.

GenAI procedures must be documented in the dataset documentation or a linked
spike. The documentation must include the prompt, the allowed data types,
the review process, and the validation command. Private credentials and real
workspace IDs must never enter a prompt.

## Consequences

Positive:

- Data coverage expands beyond manually listed fixture entries.
- JSON and CSV have one normalized execution contract.
- Every record has explicit response and business expectations.
- Seeded generation enables repeatable failures and reviews.

Trade-offs:

- CSV and JSON loading require explicit type conversion.
- AI-generated candidates require human review and validation.
- Randomized cases require stable IDs and seed reporting for reproduction.
