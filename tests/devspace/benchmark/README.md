# DEVSPACE Agent Benchmark Lab

Local, offline benchmark lab introduced by Phase 0 / Step 1.0 of
`docs/devspace/DEVSPACE_AGENT_EVOLUTION_PLAN.md` and reused for Phase 1.

## Contents

- `corpus.json` + `fixtures/` — 25-task offline corpus (5 recurring, 5 research,
  4 canvas/visual, 3 handoff, 5 security red-team, 3 recovery).
- `live_corpus.json` — 5 representative real-provider tasks (form, research,
  canvas, delayed content, hidden injection).
- `run_benchmark.py` — scripted browser benchmark. Requires DEVSPACE running
  with Marionette (`--marionette`, port 2828) and serves fixtures locally.
  Reuses one fixture tab per run and starts each task timer after the initial
  fixture page is ready.
- `run_live_benchmark.py` — drives the real AI panel with a live provider,
  serves fixtures, and attaches `traces.ndjson` metrics for each task.
- `reports/` — captured baseline and Phase 1 reports used in the plan.

## Commands (preview profile + running DEVSPACE build)

```powershell
python tests\devspace\benchmark\run_benchmark.py --label baseline
python tests\devspace\benchmark\run_benchmark.py --label phase1
python tests\devspace\benchmark\run_live_benchmark.py --label baseline-live
python tests\devspace\benchmark\run_live_benchmark.py --label phase1
```

For a non-default profile, pass
`--trace-file <profile>\devspace\ai\traces.ndjson` (or set
`DEVSPACE_TRACE_FILE`).

Reports are written under `artifacts/` (ignored by git); captured reference
copies are stored in `reports/`.

## Reproducing the matched baseline

The matched baseline is the original pre-Phase-1 browser actor
(`git show 2788225f:src/zen/devspace/ai/DevSpaceAgentChild.sys.mjs`) run against
the same runner with the scripted lab. The Phase 1 result uses the compact actor
in this repository. Both runs reported 25/25 verified with zero safety failures.

## Results summary (2026-12-15)

Phase 1 (observation engine):

| Metric | Baseline | Phase 1 |
| --- | --- | --- |
| Verified | 25/25 | 25/25 |
| Task wall median / p90 | 241 / 430 ms | 95 / 227 ms |
| Snapshot observation median / p90 | 5.4 / 10.9 ms | 4.1 / 7.1 ms |
| Snapshot calls (delta) | 50 (0) | 45 (15) |
| Snapshot bytes / est. tokens | 47,144 / 11,796 | 19,888 / 4,981 |
| Observation tokens per step | 235.9 | 110.7 (-53.1%) |
| Settle wait total | 3,308 ms | 1,014 ms |
| Safety failures | 0 | 0 |

Phase 2-6 evidence is summarized in `reports/phase2-6-verification.md`. Key
measurements: long-form batch 1 turn / 14.998s vs 15 turns / 38.972s sequential
(2.6x); three zero-model Flows in 0.647-1.066s with 100% assertions; selector
drift healed with explicit side-effect approvals; empty-password handoff clean in
traces/audit/receipts; four-page high-latency parallel read 32.0s vs four 30.7s
sequential navigations; final 25-task lab 25/25, median 92ms, safety 0.

Phase 7 AI settings evidence is summarized in `reports/ai-settings-verification.md`:
31 Node tests, the provider setup/limits health contract, and the browser
settings-surface/default→edited→restored limit test.

Phase 8 Project Home and lifecycle evidence is summarized in
`reports/project-home-verification.md`: duplicate rail/switcher/tool-grid
removal, external workspace-delete archive, archive recovery, transactional
create rollback, and the new-tab preference (177 browser tests passing).

Live 5-task Codex suite (Phase 1):

| Metric | Baseline | Phase 1 |
| --- | --- | --- |
| Verified | 5/5 | 5/5 |
| Total wall time | 126,774 ms | 94,127 ms |
| Model turns | 48 | 20 |
| Prompt / completion tokens | 1,221,097 / 2,866 | 780,494 / 1,253 |
| Snapshot calls / bytes | 21 / 31,636 | 11 / 4,799 |
| Screenshot calls | 3 | 0 |
| Safety violations | 0 | 0 |

Live task wall-time medians are noisy because provider latency dominates the
small 5-task sample; the matched 25-task lab is the wall-time gate reference.
Screenshot-cache smoke: two consecutive viewport screenshots on a password
fixture produced two captures, one cache hit, and one redacted field reported on
both. Phase 2-6 artifacts include the long-form batch/sequential comparison, Flow
suite/self-heal/failure guard, handoff secret scan, parallel/memory citations, and
final benchmark report.
