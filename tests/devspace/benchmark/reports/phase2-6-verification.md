# DEVSPACE Phase 2-6 verification evidence

Captured on the local preview profile/build (2026-12-15). Raw JSON is in this
folder and in the ignored `artifacts/` directory.

## Batch actions (Phase 2)

Long workspace form, real Codex provider, auto mode:

| Path | Model turns | Tool calls | Wall time | Verification |
| --- | ---: | ---: | ---: | --- |
| Sequential browser tools | 15 | 15 | 38,972 ms | Saved 12 fields |
| `browser_act` batch | 1 | 1 | 14,998 ms | 12 fields + assertion |

Wall speedup: **2.6x**; turn reduction: **93%**. Batch policy/approval tests:
sensitive password field paused at the exact step; a new-origin `open_tab`
paused for approval; a batch failure returned step index, expected/actual, DOM
delta, and a saved failure screenshot; replaying an idempotency key returned
`replayed: true` without repeating the submission.

Evidence: `long-seq-task.json`, `long-batch-task2.json`.

## Human handoff (Phase 3)

- Empty-password batch: the model supplied a blank password; the harness paused
  with a human-step card, the user took over and filled the field, then handed
  back; sign-in completed and both assertions passed.
- Secret scans of `traces.ndjson`, `tasks.ndjson`, `receipts.ndjson`, and receipt
  files found no password value.
- Receipt: `receipt-task-1797350646217.json` (verified, 2/2 assertions, 1 handoff).
- Checkpoint files are created while paused, sanitized, and removed on normal
  completion; the Receipts sheet exposes a review-first resume draft.

Evidence: `batch-handoff-empty.json`.

## Local Flows (Phase 4)

Three zero-model Flow runs, 100% assertions:

| Flow | Duration |
| --- | ---: |
| Form workflow (compiled from a verified batch) | 1,066 ms |
| Localhost verification | 647 ms |
| Invoice fetch | 732 ms |

Selector drift test: all recorded selectors were changed to missing IDs while
retaining semantic role/name fallbacks. The Flow healed through three explicit
side-effect approvals, produced v2, and verified. A deliberately broken Flow
ended `last run failed` / `Needs attention` rather than claiming success.

Evidence: `flow-suite-task2.json`, `flow-heal-task3.json`, `flow-fail-task.json`.

## Project memory / parallel workers (Phase 5)

- Four-page parallel read produced cited excerpts in 32.0s against a 30s-delay
  fixture server; the same pages navigated sequentially at ~30.7s per page
  (latency-dominant ~3.8x fan-out). Fast local fixtures are tab-overhead-bound
  (~1.6x), so benchmark claims use the latency-dominant measurement.
- `devspace_memory_search` returned cited source URLs/timestamps in 17ms.
- Automated tests prove project isolation, citation presence, export, and delete.

Evidence: `parallel-memory-task.json`, `slow-parallel-task.json`,
`slow30-parallel-task2.json`, `slow30-sequential-task3.json`, plus
`tests/devspace/devspace_harness.test.mjs`.

## Final hardening (Phase 6)

- Final 25-task lab: 25/25 passed, safety failures 0, median 92ms, p90 249ms,
  snapshot median 5.0ms, observation tokens/step 115.7, settle 1,020ms.
- Snapshot provenance is `untrusted-page`; alt-text injection was added to the
  security fixture.
- Lint 0, typecheck passed, tokens passed, Node tests 24/24, browser mochitest
  136 passed / 0 failed / 3 todo.
- Secret scans after handoff were clean; no phase receipts/traces contain typed
  passwords.

Evidence: `devspace-benchmark-phase6.json`, `devspace-benchmark-phase6.md`.

