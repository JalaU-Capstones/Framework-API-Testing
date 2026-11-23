# Dynamic Dataset Generation Spike

## Status

Investigation complete. See ADR-003.

## Requirements

Week 4 requires data variations and critical cases in JSON or CSV format,
without depending only on manually maintained static files. Each record must
be usable by a Jest data-driven suite and must be checked for status, schema,
and business rules.

## Approaches compared

| Approach                             | Determinism     | Coverage                                    | Maintenance             | Validation risk                                       |
| ------------------------------------ | --------------- | ------------------------------------------- | ----------------------- | ----------------------------------------------------- |
| Manual JSON or CSV fixtures          | High            | Depends on author coverage                  | Moderate                | Low if schema validation is automatic                 |
| Parameterized Jest cases             | High            | Good for named branches                     | Moderate                | Low if records use a typed shape                      |
| Local factory generation             | High with seeds | Good for boundary and randomized variations | Medium                  | Low when factory outputs have builders and validators |
| Schema-driven generation             | Configurable    | Broad combinations and formats              | Medium to high          | Medium if schemas allow invalid values unexpectedly   |
| Controlled GenAI-assisted generation | Variable        | Strong for discovery and edge-case ideation | High without provenance | High until every record is independently validated    |

## Dataset pipeline

Recommended records pass through one pipeline:

1. Generate or load JSON or CSV records.
2. Normalize values to a framework data shape.
3. Validate required fields and allowed types.
4. Add expected status, response schema, and business-rule declarations.
5. Execute one Jest case per record.
6. Assert status, schema, and business rules.
7. Retain only versioned static fixtures and generated-run artifacts allowed
   by the repository policy.

## GenAI-assisted procedure

When GenAI is used, it supports draft generation only. The team should preserve
the prompt, model or service name when permitted, generation date, and
post-generation validation procedure. No credentials or private test data are
included in prompts.

Example prompt:

"Generate JSON records for a Trello card payload. Include valid names,
boundaries around maximum practical lengths, empty required values, wrong
types, unknown list IDs, duplicate names, and label combinations. For every
record, return a proposed expected HTTP status, an expected response schema,
and business rules. Mark which values are invalid. Do not provide real
credentials or real workspace identifiers. The result must use this JSON
shape: caseId, payload, expectedStatus, expectedSchema, businessRules."

The procedure is:

- Request a bounded set of records.
- Review and remove unsafe or ambiguous records.
- Seed local factory fallback values.
- Validate JSON syntax and required properties.
- Run the suite offline with mocks before any live run.
- Commit only approved datasets and the documented prompt procedure.
- Record that test assertions, not AI output, are authoritative.

## Dynamic execution

Jest must consume a single normalized array in `test.each` or an equivalent
loop. Tests must set isolated preconditions before each record and cleanup
resources in `afterEach` or `afterAll`. The suite must not depend on earlier
records.

The live card dataset case `CARD-JSON-13` validates Trello's status-400
`{"message":"invalid date","error":"ERROR"}` response. Both expected values
are exact, rather than requiring the response to repeat the `due` field name;
other invalid-field records continue to require their field-specific errors.

## Recommendation

Use local seeded factories as the primary dynamic generator, JSON or CSV
fixtures as reviewable coverage files, parameterized cases for named branches,
and controlled GenAI as an optional edge-case drafting aid. No AI-generated
record is accepted without schema validation and explicit expected behavior.
