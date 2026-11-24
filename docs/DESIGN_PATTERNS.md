# Design Patterns

This document describes patterns used by the framework and the boundaries each
pattern is intended to preserve.

## 1. Service Object and API Client Pattern

[`src/api/trelloClient.js`](../src/api/trelloClient.js) exports a configured
Axios client. It centralizes the API base URL and adds authentication query
parameters in one request interceptor. Resource hooks use this client instead
of constructing independent clients or duplicating authentication logic.

Use the client for transport. Keep resource lifecycle behavior in hooks and
assertions in tests.

## 2. Shared Lifecycle Hooks Pattern

[`src/hooks/`](../src/hooks/) provides reusable operations for creating,
deleting, and cleaning up temporary Trello resources. For example,
`createTestBoard` creates a board through `trelloClient`, while
`cleanupBoards` deduplicates IDs, attempts every requested deletion, and
reports aggregate failures. Cleanup operations treat already-removed resources
as complete and retry transient network/socket errors with bounded backoff.

Use hooks for setup and teardown shared across suites. Do not put assertions
about a particular test case in a shared lifecycle operation.

## 3. Test Data Factory Pattern

[`src/utils/testDataFactory.js`](../src/utils/testDataFactory.js) builds
payloads for Boards, Cards, Labels, and Checklists without making network
requests. The hooks use these builders so payload defaults and shapes remain
consistent. Unit tests can verify payloads independently of Trello.

## 4. Singleton and Configuration Provider Pattern

[`src/config/configuration.js`](../src/config/configuration.js) exports one
frozen configuration provider. Node.js module caching gives consumers the
same provider, and its getters read the current environment values. The shared
client consumes the provider for its base URL and request credentials.

Configuration values must never contain committed secrets. Tests may set
environment variables and load the client in an isolated module scope.

The request client follows the same process-level Singleton rule. Jest suites
must require `src/api/trelloClient.js` instead of constructing duplicate
Axios clients. Resource hooks provide preconditions and postconditions; test
suites own scenario assertions and test-context variables.

Live integration preflight validates the configured workspace directly,
including a non-empty workspace name. Final leak cleanup is limited to newly
created test-prefixed boards inside that workspace; baseline boards, ordinary
boards, and boards in other workspaces are preserved.

See [`ADR-004-SINGLETON-CONTEXT-LIFECYCLE.md`](ADR-004-SINGLETON-CONTEXT-LIFECYCLE.md)
for the lifecycle and context decision.

## Pattern selection guidance

- Use the shared client for HTTP transport.
- Use a hook for reusable resource lifecycle operations.
- Use a data factory for deterministic payload construction.
- Keep module-specific behavior in its resource module.
- Keep test-case-specific assertions in the test suite.
