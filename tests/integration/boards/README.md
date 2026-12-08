# Boards live API checks

Run with the documented Trello credentials and workspace configured:

```sh
node scripts/runIntegration.js --testNamePattern='\[area:boards\]'
```

The safe runner snapshots the workspace and verifies run-owned cleanup afterward.
The suite is opt-in and is not part of standard CI.

Board responses must contain a nonempty name, ID, description, closed flag,
workspace ID, and URL. Optional short URLs and links, preferences, and board
state flags are type-checked only when returned by Trello.

BRD-02 GET, BRD-03 PUT, BRD-05 POST, and BRD-06 DELETE log request latency
in milliseconds. The initial ceiling is 5,000 ms per request; setup, follow-up
reads, and cleanup are excluded. Adjust the ceiling only from a recorded live
baseline, with the reason in the MR.
