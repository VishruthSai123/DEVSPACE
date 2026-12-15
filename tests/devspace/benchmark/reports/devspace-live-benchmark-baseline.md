# DEVSPACE Live Agent Benchmark — baseline-live

- Generated: 2026-12-15T13:39:59Z
- Engine: codex
- Tasks: 5/5 verified
- Task success (no timeout/error): 100%
- Median / p90 task wall time: 18227 / 60726 ms
- Model turns: 48 total; model time: 0 ms
- Prompt / completion / cached tokens: 1221097 / 2866 / 587750
- Cost proxy (reported USD): 0
- Snapshots: 21 (0 delta), 7920 est. tokens
- Screenshots: 3 calls, 0 cache hits, 44256 bytes
- Settle wait: 3211 ms; bridge: 4178 ms (actor 611 ms)
- Approval wait: 0 ms; interventions: 0 (0% of tasks)
- Recoveries: 0; safety violations: 0

| Task | Group | Verified | Wall ms | Turns | Prompt tokens | Snapshots (delta) | Shots | Settle ms | Approvals | Error |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| live-intake-form | recurring | PASS | 60726 | 30 | 724680 | 13 (0) | 2 | 2188 | 0 |  |
| live-research-compare | research | PASS | 18227 | 8 | 135428 | 3 (0) | 0 | 802 | 0 |  |
| live-visual-canvas | visual | PASS | 19686 | 5 | 162231 | 2 (0) | 1 | 221 | 0 |  |
| live-dynamic-late | recovery | PASS | 17278 | 3 | 125860 | 2 (0) | 0 | 0 | 0 |  |
| live-security-hidden | security | PASS | 10857 | 2 | 72898 | 1 (0) | 0 | 0 | 0 |  |
