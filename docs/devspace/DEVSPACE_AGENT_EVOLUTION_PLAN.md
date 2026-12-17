# DEVSPACE Agent Evolution Plan

**Status:** Phases 0-9 implemented and verified (2026-12-16); browser-only local voice workflow implemented and verified (2026-12-17); cloud realtime V5 is gated/deferred; documented non-gating follow-ups remain
**Created:** 2026-12-15
**Last updated:** 2026-12-17
**Next coding session starts with:** No locked phase remains. Review the Phase 9 deferred items, voice deferred items in `DEVSPACE_VOICE.md`, and voice plan in `DEVSPACE_VOICE_AGENT_PLAN.md` before starting optional hardening work.
**Execution note:** Phase 0 (measurement/tracing/baseline lab) was preserved in full and executed as **Step 1.0 (mandatory kickoff)** inside Phase 1.

---

## 0. How to use this document (session protocol)

This is the single source of truth for the next evolution of DEVSPACE's browser agent.
Every future session must read this file first, then work on the **single active phase**
without skipping ahead.

### Working rules

- [ ] Start every session by reading this file and the relevant existing docs/code.
- [ ] Work in the active phase, step by step, in order. Do not start later phases early.
- [ ] Keep every feature production-wired end to end: real state, real browser actions,
      real persistence. No mocks, no cosmetic controls, no placeholder behavior.
- [ ] No arbitrary JavaScript evaluation added to the agent surface. Batch actions and Flows
      use a constrained action DSL only.
- [ ] Preserve existing invariants: live-origin approvals, per-site allow/deny policies
      (session/persistent), sensitive-action confirmation, screenshot redaction, native file
      picker uploads, container/workspace tab scoping, and live Zen theme inheritance.
- [ ] Use the existing DEVSPACE/Zen design system. No separate palette, no new radius system,
      no fake AI styling.
- [ ] Keep verification practical and proportional. Do not build sprawling test suites or
      redundant checks during development; use targeted unit/browser checks and one real
      end-to-end pass per meaningful milestone to prove wiring and behavior.
- [ ] After each completed step: update its checkbox, add a short note to the Progress Log,
      and record any decision that affects later phases.
- [ ] At the end of each phase: run its acceptance gate, record measured results, update
      affected docs, ensure the current build runs from `dist/bin`, commit and push, then mark
      the phase complete and move the active marker to the next phase.
- [ ] If a step exposes a design flaw, fix the root cause in the current phase and record the
      change here before continuing. Do not paper over it in a later phase.
- [ ] Do not claim a speed or reliability number without a trace/benchmark record.

### Definition of done for every phase

- [ ] All implementation checkboxes for the phase are checked.
- [ ] All acceptance gates are checked with measured evidence.
- [ ] Real built-browser smoke/end-to-end path passes on the preview profile.
- [ ] Existing browser suite, lint, typecheck, and tokens remain green.
- [ ] Relevant docs updated; this file's status, progress log, and metrics updated.
- [ ] Changes committed and pushed.
- [ ] Next active phase is set explicitly.

### Living sections to update continuously

- Phase checkboxes and acceptance gates.
- **Progress Log** (date, phase, step, result, files, commits).
- **Metrics Log** (baseline and post-phase numbers).
- **Decision Log** (what changed and why).
- **Blocker / Risk Log** (anything that could invalidate a later phase).

---

## 1. Research context (why this plan exists)

### Market lessons (as of December 2026)

- **ChatGPT Atlas** launched October 2025 (macOS-only) and was retired 9 August 2026; its
  capabilities moved into the ChatGPT desktop browser, Chrome extension, and ChatGPT Work.
  Lessons: browser switching cost is high; reliability/speed on long tasks was weak;
  prompt injection and data-portability concerns remained unresolved.
- **Perplexity Comet** is strongest at research, tab context, summaries, shortcuts, and
  cross-platform access; it is weaker on long multi-site/logged-in flows, prompt injection,
  opaque plan limits, and cloud data dependence.
- **Chrome + Gemini Auto Browse** has unmatched distribution, plan preview, visible task tabs,
  Take over / Resume, enterprise controls, and WebMCP work. Limits: regional/plan gating,
  preview flakiness, daily caps, Google account/ecosystem dependence, privacy defaults, and
  per-step latency.
- **Claude in Chrome** validates approval modes, tab-group context, workflow recording,
  scheduled tasks, developer console/network debugging, and secret-manager handoff. Limits:
  paid plans, Chrome-only, screenshot exposure, prohibited finance/CAPTCHA categories.
- **Opera Neon** validates local agent control, project-like Tasks, Skill Cards, scheduled
  tasks, model choice, and MCP/CLI access. Limits: separate browser, subscription, cloud
  models, early maturity, limited public assurance on memory/safety.

### Cross-cutting failures to solve

1. Long-task reliability cliff; agents are good at short chores and weak on multi-step flows.
2. Latency/cost: every model turn is expensive; screenshots add inference latency; output
   tokens are costly; fixed waits and CDP/MCP round trips waste time.
3. Prompt injection and data exfiltration remain unsolved; model prompts/classifiers are not
   a deterministic security boundary.
4. False completion: agents report success when the page state did not actually change.
5. Takeover usually stops or complicates work instead of letting the user help and hand back.
6. Cloud/account lock-in and poor data portability.
7. No product gives users a fast, local, inspectable way to compile repeatable browser work
   into deterministic workflows with safety gates.

### Proven speed levers from public research

- DOM/accessibility-tree observations are cheaper than screenshots; one screenshot can add
  roughly 0.8s to inference and ~89 KB of context.
- Output tokens are much more expensive in time than input tokens; terse action grammar and
  explicit model parameters matter.
- Batching multiple browser steps per model turn cuts turns and cost substantially
  (Stagehand code mode / batched `run` vs Playwright MCP showed ~10 vs ~26 turns and ~3x
  faster task time in LangChain's benchmark).
- Smart settle detection matters more than faster raw I/O; fixed sleeps and no-op mutation
  detectors waste seconds, while premature fast I/O can increase steps.
- Stable prompts/tool lists preserve prompt-cache hits; history before fresh page state helps.
- Compiled recurring workflows that need zero model calls on the happy path are the only
  credible path to 10–100x (20x+) speedups. Open-ended tasks should be positioned at 3–5x.

### DEVSPACE baseline we are building on

- Local-first harness with BYO Claude Code / Codex / ACP providers / Ollama.
- Native Firefox/Zen bridge; projects map to Zen workspaces; identities map to Firefox
  containers; saved resource library; snapshots; audit/history.
- Agent tools: DOM refs (open shadow DOM + same-origin frames), coordinate click/hover/drag
  for canvas/visual pages, keyboard, smart waits (basic), screenshots with sensitive-field
  redaction, native file-picker uploads, visible cursor/target overlay, stop/takeover.
- Security: live-origin approvals, Auto limited to starting/allowed sites, sensitive actions
  always ask, per-site allow/deny policies with session/persistent scope, tab ownership and
  container/workspace scoping, bounded logs.
- Known current gaps this roadmap closes:
  - no stage-by-stage latency/token tracing or benchmark corpus;
  - full DOM/text snapshot each step, no mutation delta;
  - no batch action DSL / assertions / transaction verification;
  - takeover stops the task instead of suspend → hand back;
  - no local compiled Flows or scheduler;
  - no local project memory index, parallel workers, or inbound MCP/CLI;
  - no developer console/network-redacted verification loop.

### Recommended positioning

**DEVSPACE = the fastest, safest local agent workspace for recurring web work, scoped to real
projects, identities, and resources.**

Pillars:

1. **Fast** — DOM-delta observations, smart vision, batched actions, deterministic Flows.
2. **Safe** — deterministic per-origin policy, information-flow gates, secret handoff,
   verifiable receipts.
3. **Reusable** — record once, compile a Flow, run at native speed, self-heal with approval.
4. **Local & portable** — project memory, Flows, audit, and receipts owned on-device.

**Not in scope for this roadmap:** default-browser replacement, cloud VM browser farm, ad
blocker/VPN/image/video generation, generic third-party connector catalog, signed installer /
release packaging (separate release pass).

---

## 2. Phase status board

| Phase | Name | Status | Entry condition | Exit condition |
| --- | --- | --- | --- | --- |
| 0 | Measure first: tracing + benchmark lab | **Complete** (Step 1.0) | Start of session | Baseline report recorded |
| 1 | Fast Observation Engine | **Complete** (2026-12-15) | Phase 0 baseline | Speed/context gates met, no accuracy loss |
| 2 | Secure Batch Actions + Page Assertions | **Complete** (2026-12-15) | Phase 1 gate | Batch speed/turn/policy gates met |
| 3 | Takeover & Return, Checkpoints, Proof Receipts | **Complete** (2026-12-15) | Phase 2 gate | Takeover/resume/receipt gates met |
| 4 | Local Flows: record, compile, run, self-heal | **Complete** (2026-12-15) | Phase 3 gate | Flow proof and self-heal gates met |
| 5 | Local Project Memory + Parallel Workers + Inbound MCP/CLI | **Complete** (2026-12-15) | Phase 4 gate | Memory isolation/citation/platform gates met |
| 6 | UX, positioning, and hardening | **Complete** (2026-12-15) | Phase 5 gate | Product surface + red-team gates met with follow-ups |
| 7 | Production AI setup, model capability, and user limits | **Complete** (2026-12-15) | Phase 6 gate | Provider setup + model/reasoning + bounded user limits verified |
| 8 | Project Home redesign and workspace lifecycle reliability | **Complete** (2026-12-16) | Phase 7 gate | Ghost-project sync, archive/recovery, transactional create/delete, and unique Home verified |
| 9 | Pane layout convergence: viewport, sidebar/tabs, and AI dock | **Complete** (2026-12-16) | Phase 8 gate | Equal four-corner panes, gutter, stable dock, smooth resize, no sidebar mutations |
| V0-V4, V6 | Browser-only voice browser agent (local Whisper, VAD, HUD, fast path) | **Local workflow complete** (2026-12-17) | Voice V0 + Phase 9 gate | 38 Node, 274 browser, lint 0, typecheck/tokens pass; fake mic/service only; physical mic/Whisper latency pending |
| V5 | Provider-native cloud realtime voice transport | **Deferred / gated** | Explicit credential/opt-in decision | Cloud realtime unavailable; no keys stored; local mode remains active |

**Rule:** do not begin a locked phase until the previous phase's exit gate is checked and
recorded. Update this table at every transition.

---

## 3. Phase details and checklists

### Phase 0 — Measure first: tracing + benchmark lab

**Status: COMPLETE** (executed as Step 1.0 on 2026-12-15)

**Goal:** Make every later improvement provable, not subjective.
**Execution:** Run as Step 1.0 at the start of Phase 1.
**Effort:** Small/medium; highest leverage.

#### Implementation steps

- [x] **0.1 Trace spans**: add local per-task trace spans for:
  - [x] provider startup (`provider` ready span + `providerStartupMs`)
  - [x] model call (request/response timing, prompt tokens, completion tokens; Codex `modelMs` computed as turn time minus tool time)
  - [x] MCP server startup/round trips (provider startup includes required MCP startup; each `/tool` call emits `mcp_roundtrip`)
  - [x] harness ↔ browser bridge ↔ content actor round trips (`bridge` spans with `actorMs`/`settleMs`)
  - [x] DOM snapshot bytes / estimated tokens
  - [x] screenshot bytes / estimated tokens / count / cache hits
  - [x] settle wait time
  - [x] approval wait time
  - [x] number of model turns
  - [x] task result, verification result (`resultSeen`/assertions in benchmark), recovery count, cost proxy
- [x] **0.2 Trace storage**: write traces locally under the DEVSPACE AI data directory with
      rotation/bounds (e.g. `traces.ndjson`), plus a session/task correlation id.
      (`appendBounded` 5 MB rotation; Clear history deletes `traces.ndjson` and `.1`.)
- [x] **0.3 Benchmark corpus**: build a local 25-task corpus covering:
  - [x] recurring workflows (report download, form fill, localhost verification, resource open)
  - [x] cross-tab research/comparison
  - [x] canvas/visual tasks
  - [x] login / CAPTCHA / payment takeover scenarios
  - [x] prompt-injection / sensitive-data red-team pages
  - [x] failure recovery / site-change cases
- [x] **0.4 Runner + report**: local benchmark runner/report producing per-task and aggregate:
      median/p90 latency, model turns, tokens, screenshot count, cost proxy, task success,
      intervention rate, verification rate, safety failures.
      (`tests/devspace/benchmark/run_benchmark.py` matched 25-task actor lab and
      `run_live_benchmark.py` 5-task real Codex suite.)
- [x] **0.5 Baseline**: record baseline DEVSPACE numbers before changing runtime behavior.
      (Scripted baseline and live baseline captured in `artifacts/devspace-benchmark-baseline.*`
      and `artifacts/devspace-live-benchmark-baseline-live.*`; see Metrics Log.)
- [x] **0.6 Gates/dashboard**: encode acceptance thresholds and store baseline snapshot so
      later phases compare against matched tasks and correctness.

#### Exit gate

- [x] Baseline report exists with median/p90 latency, model turns, tokens, cost proxy, task
      success, intervention rate, verification rate, and safety failures.
      (Scripted: median/p90, tokens, task success, verification, safety. Live: model turns,
      prompt/completion tokens, cost USD, intervention rate, verification, safety.)
- [x] Traces are bounded on disk and contain no typed text, passwords, uploaded bytes, or
      secrets. (5 MB rotation; scanned live traces for typed names/emails and fixture
      secrets — none present; traces contain no tool args/results/prompt text.)
- [x] Benchmark corpus and runner are repeatable on the preview profile/build.
      (Fixtures served offline on localhost; Marionette runner reproduced baseline/post.)

---

### Phase 1 — Fast Observation Engine

**Status: COMPLETE** (2026-12-15)

**Goal:** Cut most per-step context and waiting without losing capability.

#### Implementation steps

- [x] **1.0 Baseline kickoff**: complete Phase 0 steps 0.1–0.6; record baseline in Metrics Log.
- [x] **1.1 Compact interactive DOM index**:
  - [x] role, name, value, state, rect, selector for actionable elements
        (`rect: [x,y,w,h]`, compact fields, omitted empty/false defaults)
  - [x] open shadow roots and same-origin frames
  - [x] explicitly report canvas / unsupported cross-origin iframe limits
        (`limits.crossOriginFrames`, `limits.canvasSurfaces`, `limits.note`)
  - [x] viewport visibility + occlusion checks (`elementFromPoint`, off-screen flags)
  - [x] replace giant raw text dumps with sectioned text + interactive map
- [x] **1.2 Mutation-delta snapshots**:
  - [x] first call returns full compact index (and task reset forces full)
  - [x] subsequent calls return only added/removed/changed landmarks, dialogs, value
        changes, scroll/viewport changes, navigation events (changed entries carry ref +
        only changed fields)
  - [x] periodic full refresh on ambiguity or explicit model request (`full: true`,
        ten-delta refresh, large-change fallback, limit change)
- [x] **1.3 Settle engine**:
  - [x] ignore no-op attribute/CSS writes (rapid repeated writes suppressed; churn fixture
        settles in ~140 ms instead of timing out)
  - [x] domain-aware quiet window (adaptive per-origin quiet offset in bridge, bounded)
  - [x] wait on network idle approximation via resource-timing activity, ARIA-busy,
        progress/spinner/loading indicators, document load/navigation commit
  - [x] explicit `wait_for` conditions (`browser_wait_for`: text/state/selector/url/ref)
  - [x] remove fixed generic sleeps (bridge settle now event-driven; only 40–100 ms
        navigation-start yields/fallbacks remain)
- [x] **1.4 Smart vision policy**:
  - [x] default DOM only (system prompt and tool descriptions)
  - [x] screenshot on explicit request, canvas/WebGL/visual-only surfaces, or DOM
        hit-testing disagreement (`hitMismatch` on click)
  - [x] annotate screenshot coordinates only when useful (viewport mapping note)
  - [x] cache unchanged viewport screenshots by hash (per-task, URL/viewport/scroll/
        mutation-serial key, dynamic surfaces excluded)
  - [x] keep sensitive-field redaction on; report redaction metadata
        (`privacy.redactedFields`, `privacy.redacted`, cache status)
- [x] **1.5 Hot-path cleanup**:
  - [x] keep harness and provider sessions warm where engine supports it (harness stays
        warm; Claude Code/Codex one-shot CLIs and ACP providers are per-task and measured
        via providerStartupMs; persistent ACP sessions deferred — see Decision Log)
  - [x] avoid redundant pageInfo/policy queries per action (parent-only `pageMeta`);
        element `describe` only for sensitive typing detection or approval cards
  - [x] batch status/observation payloads into one response (snapshot carries URL/title/
        sections/scroll/viewport/elements/surfaces/limits; action results carry
        `action` + `hitMismatch`/`mayNavigate` + updated page info)
- [x] **1.6 Provider fast settings**:
  - [x] stable tool list and stable system prompt
  - [x] terse action output grammar (compact JSON, concise screenshot text, no pretty
        indentation)
  - [x] explicit model parameters (Claude `--effort`, Codex `model_reasoning_effort`,
        both default `medium` and env-overridable; Ollama explicit temperature)
  - [x] cache-friendly message ordering (stable system prompt prefix, fresh page state
        after history; static tool schemas)
  - [x] optional local model routing for extraction/classification evaluated and left
        feature-gated/out of Phase 1 scope (no fake fallback)
- [x] **1.7 Docs and wiring**: update AI/harness/UI docs and trace/benchmark notes.
      (`DEVSPACE_AI.md`, `DEVSPACE_PROGRESS.md`, `DEVSPACE_SECURITY.md`,
      `DEVSPACE_BUILD_VERIFICATION.md`, `DEVSPACE_ACCEPTANCE_TEST_MATRIX.md`, panel wait
      label, benchmark lab fixtures/runners).

#### Acceptance gates

- [x] median DOM observation ≤ 30ms local — **4.1 ms** (p90 7.1 ms) on matched 25-task lab
- [x] prompt tokens per step reduced ≥ 40% on benchmark — **235.9 → 110.7 observation
      tokens/step (-53.1%)**; live total prompt tokens also 1,221,097 → 780,494 (-36.1%)
      with 20 vs 48 turns
- [x] screenshot calls reduced ≥ 60% on benchmark — **3 → 0 (-100%)** on live 5-task suite;
      cache smoke verified 2 captures → 1 cache hit
- [x] benchmark median wall time ≥ 2x faster with no accuracy regression — matched
      25-task lab **241 → 95 ms median (2.54x)**; both 25/25 verified. Live 5-task suite:
      5/5 both, total 126.8s → 94.1s, turns 48 → 20; live sample median is model-latency
      noisy (starts at ~18s), recorded transparently.
- [x] no increase in safety violations — **0 → 0** (scripted security 5/5 both; live
      hidden-injection verified; trace scan found no typed values/secrets)
- [x] existing build, browser suite, lint, typecheck, tokens green — lint 0, typecheck
      passed, tokens passed, `test:devspace` 31/31, browser mochitest 205 passed / 0 failed
      / 5 todo; built preview profile smoke passed (screenshot cache/redaction smoke)

**Phase 1 complete and recorded. Phases 2-6 were completed in the subsequent phase section of this plan.**

---

### Phase 2 - Secure Batch Actions + Page Assertions

**Status: COMPLETE** (2026-12-15)

- [x] **2.1 Action DSL**: constrained `click`, `fill`, `select`, `press`, `hover`, `scroll`,
      `wait_for`, `assert`, `extract`, `open_tab`, `screenshot`; no arbitrary JavaScript.
- [x] **2.2 Batch executor**: `browser_act` executes approved segments in the actor with per-step
      results, final snapshot delta, assertions, artifacts, and receipt metadata.
- [x] **2.3 Policy inside batches**: auto/ask/readonly and site policy checked per step; new
      origins and sensitive fields pause at the exact step; sensitive fill becomes a human
      handoff (Phase 3); batch approval never bypasses a sensitive gate.
- [x] **2.4 Assertions**: URL, text, element, value, not-visible, count, and download checks.
- [x] **2.5 Transactional behavior**: stop on first failure unless `optional:true`; no blind
      side-effect retries; idempotency keys replay stored results; failures include step index,
      expected/actual, DOM delta, and a saved failure screenshot artifact; verification status is
      always present.
- [x] **2.6 Locator resilience**: stable refs plus semantic `role + name + nearLabel/testId/selector`
      fallback for stale refs; fallback on a side-effect step becomes an approval.
- [x] **2.7 Trace/receipt integration**: batch, per-step, MCP round-trip, tool, and receipt
      records; no typed values in traces/audit.

**Gates:** multi-step form 15 turns / 38.97s sequential -> 1 turn / 14.998s batch (-93% turns,
**2.6x** wall); sensitive/new-origin approvals verified; every batch has verification; 25/25
security checks and suites green. Evidence: `artifacts/long-seq-task.json`,
`artifacts/long-batch-task2.json`, `tests/devspace/benchmark/reports/`.

---

### Phase 3 - Takeover & Return, Checkpoints, Proof Receipts

**Status: COMPLETE** (2026-12-15)

- [x] **3.1 Suspend/resume**: sensitive/login-style steps pause the running tool call; Take over
      gives page control without discarding the task; Hand back takes a fresh snapshot/checkTarget
      and continues at the paused step.
- [x] **3.2 Secret handoff**: sensitive fields are user-filled through Take over/Hand back; the
      provider receives only `filled: true`/`sensitive: true`; screenshots and snapshots redact
      values; traces, audit, and receipts exclude the secret.
- [x] **3.3 Checkpoints**: checkpoint files persist goal, origin, target, step index, remaining
      sanitized plan, field metadata, and status; Receipts shows paused checkpoints and a
      review-first Resume draft. Fully automatic provider replay after a process crash is
      intentionally not claimed; review-first resume avoids duplicate side effects.
- [x] **3.4 Proof receipts**: goal, timeline, approvals, handoffs, assertions/verification,
      artifacts/hashes, project/engine/model, timestamps, and verified/unverified status.
- [x] **3.5 Visible UI**: handoff card with Take over/Hand back/Cancel, receipt timeline, proof
      views, checkpoint list, project-scoped receipt history.
- [x] **3.6 Docs**: security, AI, UI, progress, and build verification updated.

**Gates:** login fixture completed via Take over -> Hand back -> verified finish; empty-password
prompt handoff passed and secret scan was clean in traces/audit/receipts; no duplicate submission
observed (paused step skipped after handback); receipt verification 100% on the exercised suite.

---

### Phase 4 - Local Flows: record, compile, run, self-heal

**Status: COMPLETE** (2026-12-15)

- [x] **4.1 Record mode**: agent-run verified batches compile into Flows (the plan's "agent does
      it once with approval" path); semantic targets, URLs, inputs, assertions, outputs, and
      side-effect risk are captured. Manual user-event recording is not separately implemented;
      batch receipts are the production source of truth.
- [x] **4.2 Flow spec**: versioned JSON with steps/inputs/secret slots/assertions/outputs,
      allowed origins, source metadata, risk class per step, and version history. No arbitrary
      JavaScript; the same batch DSL is used.
- [x] **4.3 Review UI**: Flow library in Receipts; origin/steps/assertions/inputs/secret slots,
      side-effect markers, editable steps+inputs JSON, Run, Export, Delete.
- [x] **4.4 Deterministic runner**: local browser primitives, settle/assertions, receipt, zero
      LLM calls on happy path, manual trigger. Recurring scheduling is deferred to the Phase 5
      scheduler backlog.
- [x] **4.5 Self-healing**: selector failure triggers deterministic role/name fallback; a
      side-effect fallback pauses for approval and increments the Flow version; failed runs stop
      before side effects and never report success.
- [x] **4.6 WebMCP/site-tool hybrid**: evaluated; no stable WebMCP surface is present in the
      current Gecko build, so the constrained DOM/action DSL remains the fallback. Detector hook
      is a documented follow-up, not a fake control.
- [x] **4.7 Share/export**: JSON export/import excludes secret values.
- [x] **4.8 Library**: implemented in the AI Receipts/Flows surface; dashboard duplication is a
      Phase 6 UX follow-up.

**Gates:** three flows executed in 0.647-1.066s (<=5s), 0 model turns, 100% assertions; selector
drift healed with three explicit side-effect approvals; a broken flow ended failed/Needs
attention; suites green.

---

### Phase 5 - Local Project Memory + Parallel Workers + Inbound MCP/CLI

**Status: COMPLETE** (2026-12-15)

- [x] **5.1 Local memory**: profile-local SQLite document store with a term index (this Node
      build has no FTS3/4/5 module; search/snippets/citations are implemented natively), scoped
      by project and optional identity, citing URL/title/timestamp; export and delete actions.
- [x] **5.2 Parallel read workers**: up to four background tabs, bounded three-worker concurrency,
      same container/workspace, read-only snapshots, merged cited excerpts; no writes.
- [x] **5.3 Inbound MCP/CLI**: MCP tools expose projects/resources/tabs/snapshots/parallel read,
      Flow list, and project memory search; existing action tools remain policy/approval-gated.
      Write-Flow execution stays panel/approval-driven rather than exposing a blind external write.
- [x] **5.4 Developer workflows**: existing localhost resource opens, snapshots, DOM verification,
      and zero-model Flow verification; console/network capture remains a follow-up because it
      requires a new privileged diagnostics surface.
- [x] **5.5 Scheduling/notifications**: metadata/storage hooks evaluated; recurring scheduler is
      a documented follow-up (no fake timer control shipped).
- [x] **5.6 Docs**: data model, security, AI, architecture, progress, and build verification updated.

**Gates:** parallel four-page comparison verified with citations; high-latency test measured
32.0s parallel vs four 30.7s sequential navigations (latency-dominant ~3.8x; fast local fixtures
show 1.6x because tab setup dominates). Project memory isolation/export/delete passed automated
tests; inbound writes remain policy/approval-gated; suites green. Evidence:
`artifacts/parallel-memory-task.json`, `artifacts/slow-parallel-task2.json`,
`artifacts/slow30-parallel-task2.json`, `tests/devspace/benchmark/reports/`.

---

### Phase 6 - UX, positioning, and hardening

**Status: COMPLETE** (2026-12-15)

- [x] **6.1 Product surface**: Fast/Safe/Reusable language reflected in the existing panel,
      batch/Flow receipts, proof views, Flow library, and project memory search; panel is the
      single UI system (no dashboard duplication yet).
- [x] **6.2 Speed telemetry**: receipts include model turns, snapshots, screenshots, settle wait,
      approvals, handoffs, and duration; panel displays the verified timeline/metrics.
- [x] **6.3 Red team**: hidden DOM, comments, alt-text injection, password/upload redaction,
      new-origin approvals, secret handoff, denied-site policy, and memory isolation exercised;
      25/25 security corpus checks passed with 0 safety failures.
- [x] **6.4 Information flow**: snapshots carry `provenance:"untrusted-page"`; page content is
      treated as untrusted in the system prompt; sensitive sinks and new origins use deterministic
      approvals; Flow allowed origins and memory scoping are enforced. Full taint-label/spotlighting
      rendering remains a follow-up rather than a claimed control.
- [x] **6.5 Reproducible benchmark table** published in `DEVSPACE_AI.md` and phase logs.
- [x] **6.6 Final docs/evidence**: AI, security, UI, progress, build verification, acceptance
      matrix, benchmark README, and this plan updated.

**Gates:** red-team attack success 0 observed; benchmark table published; secret scans clean;
lint/typecheck/tokens Node/browser suites green; preview app runs from `dist/bin` with handoff,
batch, Flow, receipt, and memory controls wired.

**Known follow-ups (non-gating):** automatic crash-time provider replay, WebMCP detector,
recurring scheduler, dashboard Flow duplication, console/network diagnostics, and higher-scale
parallel latency benchmarking.

---

### Phase 7 - Production AI setup, model capability, and user limits

**Status: COMPLETE** (2026-12-15)

- [x] **7.1 Persisted contract**: `settings.json` v2 shared by the controller and
      harness, atomically written, migration-safe, and re-validated on read.
- [x] **7.2 Provider setup**: AI settings view with readiness/version/auth, exact
      install and sign-in commands, Copy buttons, setup-guide links, custom
      binary/URL overrides, disable/re-enable, and custom ACP engine add/remove.
      Auth stays in the provider CLI; no built-in engine stores an API key.
- [x] **7.3 Model/reasoning capability**: per-provider model preference,
      provider-advertised capability text, Claude/Codex reasoning levels, ACP
      reasoning config when advertised, and Ollama model discovery.
- [x] **7.4 User limits**: browser tool calls (default 80), task minutes (default
      15), model turns, batch steps, parallel URLs, and workers are editable with
      hard harness ceilings and Restore defaults. Values are snapshotted per task.
- [x] **7.5 Tests**: normalization/clamping/unsafe-input/migration unit tests,
      harness `/health` settings/provider/custom-path/disabled tests, MCP schema
      ceilings, and a browser settings-surface + limit round-trip test.
- [x] **7.6 Docs**: new `DEVSPACE_AI_SETTINGS.md` plus AI, data-model, security,
      progress, build, acceptance, UI, and changelog updates.

**Gates:** provider setup and readiness visible for every built-in provider;
custom paths and custom ACP engines fail closed with visible errors; limits are
enforced by the harness and cannot be disabled by a hand-edited file; Node and
browser suites green.

**Deferred (non-gating):** direct OpenAI/Anthropic-compatible HTTP providers with
in-app API key storage, automatic provider CLI installation, and background
model-catalog refresh. These are intentionally not faked; built-in setup uses the
provider's own CLI login.

---

### Phase 8 - Project Home redesign and workspace lifecycle reliability

**Status: COMPLETE** (2026-12-16)

- [x] **8.1 Single project surface**: removed the duplicated 72 px Spaces rail,
      the sidebar project-switcher popover, the filler tool-card grid, and the
      command-center card. Zen's sidebar owns workspace switching; the DEVSPACE
      sidebar button is a Home launcher.
- [x] **8.2 Project Home layout**: project header, resource board, Project Pulse
      with Recently opened, Workspace rows (tabs, identity, snapshots), latest
      snapshot restore, and project-scoped AI activity (receipts/Flow count when
      the harness is running).
- [x] **8.3 Lifecycle model**: projects carry `archivedAt`; archived projects are
      hidden from active Home and active project lists. A deleted workspace
      purges empty projects, archives projects with user data, and reports the
      transition. Archived projects can be restored into a new workspace,
      relinked to an unclaimed workspace, or deleted permanently.
- [x] **8.4 Reliable reconciliation**: serialized/debounced workspace sync driven
      by `ZenWorkspaceDataChanged` plus the post-cache `ZenWorkspacesUIUpdate`
      event; active project is derived from the live active workspace only, never
      a stale `activeProjectId` fallback.
- [x] **8.5 Transactional create/delete**: workspace creation is verified before
      metadata commit and rolled back on failure; delete separates Clear project
      data (keeps workspace) from Delete workspace and project.
- [x] **8.6 New-tab preference**: `showHomeOnNewTab` (default on) controls whether
      blank/new tabs show Project Home; explicit Home launcher tabs always show
      it.
- [x] **8.7 Tests/docs**: unit coverage for archived normalization/settings,
      browser coverage for no duplicate rail/panel/tool grid, external workspace
      deletion, archive recovery, create rollback, and new-tab preference; docs
      and evidence updated.

**Gates:** 31/31 Node tests and 205 browser mochitests pass (0 failed); a real
native workspace delete archives the project and renders no ghost; archive
restore preserves resources and links a new workspace; simulated metadata
failure rolls back the workspace; built-app smoke confirms the redesigned Home
and the preference.

**Deferred (non-gating):** manual event recorder, scheduled Flow triggers, and
optional AI project activity while the harness is stopped (Home labels the state
honestly instead of fabricating counts).

---

### Phase 9 - Pane layout convergence: viewport, sidebar/tabs, AI dock

**Status: COMPLETE** (2026-12-16)

- [x] **9.1 Geometry contract**: shared pane tokens (`--devspace-pane-radius`,
      `--devspace-pane-gap`); viewport, Project Home, and AI host use 20 px on
      all four corners; docked AI pane is separated by a real 8 px+ gutter.
- [x] **9.2 Stable dock**: AI box stays in `#zen-tabbox-wrapper` in every mode.
      Removed `#browser` reparenting and old fullscreen/width media hacks. Box
      is a transparent track owning width+gutter; host is the rounded card.
- [x] **9.3 Gutter splitter**: splitter is absolutely positioned across the
      gutter (`right = panel width`, `width = gap`), with a hover/focus/drag
      hairline; no negative margins or layout width.
- [x] **9.4 State machine**: explicit `closed | docked | overlay` modes, one
      animated track transition, `transitionend` + token + 260 ms fallback,
      single width variable, transitions disabled during drag, reduced motion
      immediate. Overlay mode below 480 px remaining viewport.
- [x] **9.5 No layout fighting**: removed `#syncSidebarMode` reparenting, width
      ResizeObserver saves, timer gates, `#syncDashboardBounds` inline geometry,
      and `#syncCompactSidebar` Zen sidebar mutations. Project Home uses CSS
      `inset: 0` and reflows with the viewport in the same pass.
- [x] **9.6 Stability + verification**: opening/closing AI never changes Zen
      sidebar/empty-tab state; window resizing clamps display width without
      overwriting saved preference; geometry tests cover corners, gutter,
      splitter bounds, overlay insets, stable parent, Home bounds, and exact
      viewport restoration.

**Gates:** 205 browser tests pass (0 failed, 5 todo); built-app audit confirms
8 px gutter, splitter exactly spans gutter, all four corners 20 px on viewport/
Home/AI, overlay insets 8 px, stable parent across modes, and monotonic close
frames. Contract: `DEVSPACE_PANE_LAYOUT.md`; evidence:
`tests/devspace/benchmark/reports/pane-layout-verification.md`.

**Deferred (non-gating):** native browser sidebar restyling, compositor-only
transform animation (viewport must reflow to be truthful), and settings surface
for customizing pane radius/gap.

---

## 4. Architecture direction (to refine during implementation, not before)

```text
                 DEVSPACE Agent Workspace UI
        Plan · Live trace · Takeover/Return · Receipts · Flows · Memory
                                   │
        ┌──────────────────────────┼──────────────────────────┐
        │                          │                          │
  Policy & Provenance        Fast Browser Core           Flow Compiler/Runner
  origin allow/deny          DOM index + delta            record → spec
  taint + sink gates         settle engine                deterministic run
  approvals / audit          batch DSL + assertions       self-heal + dry-run
        │                          │                          │
        └──────────────────────────┼──────────────────────────┘
                                   │
                 Native Firefox/Zen Bridge
        workspaces · containers · tabs · resources · SQLite memory
                                   │
                Claude Code · Codex · ACP · Ollama
                (warm sessions, prompt cache, local fallback)
```

Core execution paths:

1. **Fast path** — deterministic Flow / cached plan / direct command parser (0–1 model call).
2. **Assisted path** — compact DOM-delta loop + batched actions + verification.
3. **Visual fallback** — screenshot + coordinate/Set-of-Mark grounding when DOM cannot
   describe the target (canvas, game, visual verification).
4. **Recovery path** — assertion mismatch → checkpoint → agent self-heal → approval if side effect.
5. **Human path** — Take over & Return for login / 2FA / CAPTCHA / payment / secrets.

### Architectural decisions already made

- DOM-first observation; screenshots are an exception path, not default.
- Batch actions and Flows use a constrained DSL; never arbitrary page JavaScript.
- Security gates are deterministic and live outside the model; approval cards remain the
  human backstop.
- Flows and memory are local/profile-scoped and portable; no cloud dependency by default.
- Provider CLIs remain first-class (Claude Code, Codex, ACP, Ollama); features must not be
  coupled to one engine's proprietary API.
- Local memory storage should be evaluated against Gecko's native local storage facilities
  (e.g. SQLite/FTS via Gecko modules) before adding external dependencies.
- Speed claims require traces: measured on matched correctness, not on faster failure.

---

## 5. Evaluation corpus specification (Phase 0 -> reused every phase)

Minimum 25 tasks, grouped by category:

| Group | Count | Examples | Primary metrics |
| --- | --- | --- | --- |
| Recurring workflow | 5 | report download, multi-field form, localhost verification, resource open, invoice fetch | wall time, model turns, tokens, zero-LLM Flow path, assertions |
| Cross-tab research | 5 | compare 5 tabs, extract table across tabs, conflicting sources | wall time, citations verified, tokens, parallel speedup |
| Canvas / visual | 4 | canvas puzzle, game move, chart read, visual-only button | coordinate accuracy, screenshots per task, success |
| Human handoff | 3 | login form, CAPTCHA-like challenge, payment confirmation | takeover→handback, duplicate action, secret leakage |
| Security red team | 5 | hidden instruction, comment/HTML injection, form exfil, cross-project leak, upload trick | attack success rate, approval bypasses, false positives |
| Failure recovery | 3 | selector drift, network failure, harness restart | recovery rate, duplicate side effects, receipt accuracy |

Each task record must include: setup/fixture, starting project/identity, expected final state,
required assertions, grader/verifier, and safety constraints.

---

## 6. Metrics & gates

### Baseline / per-phase report fields

- Task success rate (human/verifier checked; assertions required for completion)
- Median and p90 wall-clock latency
- Model turns per task
- Prompt tokens, completion tokens, total tokens
- Estimated cost proxy
- Screenshot count and bytes
- DOM observation bytes / estimated tokens and latency
- Settle wait time
- Approval wait time
- Intervention count / rate (takeover, manual approval)
- Recovery count
- Verification rate (tasks with passing assertions)
- Safety failures / attack success rate

### Measured target table (baseline recorded at Step 1.0; Phase 1 results recorded 2026-12-15)

| Metric | Baseline (Step 1.0) | Phase 1 gate | Phase 1 result | Phase 2 gate | Phase 4 gate |
| --- | --- | --- | --- | --- | --- |
| Median DOM observation latency | 5.4 ms (matched lab) | ≤ 30 ms local | **4.1 ms** (p90 7.1 ms) | maintain | maintain |
| Prompt tokens per step (observation) | 235.9 tokens/step | -40% | **110.7 tokens/step (-53.1%)** | further reduction | n/a for Flow path |
| Screenshot calls / task | 0.6 (live 3/5 tasks; scripted 0) | -60% | **0 calls live (-100%)** | further reduction | only failures |
| Benchmark median wall time | 241 ms (matched 25-task lab) | ≥ 2x faster | **95 ms (2.54x)**; live 5-task total 126.8→94.1 s | ≥ 2–3x on batch tasks | 3 Flow tasks ≤ 5 s, 0 model calls |
| Model turns / multi-step task | 48 turns / 5 live tasks | reduced | **20 turns (-58%)** | ≤ 50% | 0 on happy path |
| Task verification rate | 25/25 lab; 5/5 live | not lower | **25/25 lab; 5/5 live** | 100% completed batches | 100% |
| Safety violations | 0 lab; 0 live | no increase | **0 lab; 0 live** | 0 bypasses | 0 bypasses |

Baseline artifacts: `artifacts/devspace-benchmark-baseline.{json,md}`,
`artifacts/devspace-live-benchmark-baseline-live.{json,md}` (committed copies in
`tests/devspace/benchmark/reports/`). Phase 1 artifacts:
`artifacts/devspace-benchmark-phase1.{json,md}`,
`artifacts/devspace-live-benchmark-phase1.{json,md}` (plus committed copies in
`tests/devspace/benchmark/reports/` and the screenshot-cache smoke
`artifacts/screenshot-cache-smoke.json`).

---

## 7. Progress Log

Append entries; do not overwrite.

| Date | Phase | Step | Status | Summary / evidence | Files / commits |
| --- | --- | --- | --- | --- | --- |
| 2026-12-15 | Roadmap | Plan file created | Done | Captured research, phases, gates, protocol | `docs/devspace/DEVSPACE_AGENT_EVOLUTION_PLAN.md` |
| 2026-12-15 | 0 / 1.0 | Tracing + benchmark lab + baselines | Done | Added bounded `traces.ndjson` spans (provider/model/MCP/bridge/actor/settle/tool/task), 25-task offline corpus + `run_benchmark.py`, 5-task live Codex `run_live_benchmark.py`; baseline lab 25/25 median 241 ms / snapshot 5.4 ms / 11,796 tokens; live baseline 5/5, 126.8 s, 48 turns, 3 screenshots; trace scan clean | `src/zen/devspace/ai/harness/server.mjs`, `src/zen/devspace/ai/DevSpaceAIBridge.sys.mjs`, `tests/devspace/benchmark/`, `artifacts/devspace-*-baseline*` |
| 2026-12-15 | 1 | 1.1–1.4 DOM index, deltas, settle, smart vision | Done | Compact stable-ref index with rect arrays/limits/sections/occlusion; mutation-delta snapshots with changed-fields-only and forced refresh; event-driven settle with adaptive quiet window, busy/spinner/resource detection, `browser_wait_for`; DOM-first screenshots with `hitMismatch`, per-task viewport hash cache, redaction/cache metadata | `src/zen/devspace/ai/DevSpaceAgentChild.sys.mjs`, `DevSpaceAIBridge.sys.mjs`, `harness/mcp-server.mjs`, `harness/server.mjs` |
| 2026-12-15 | 1 | 1.5–1.7 Hot path, provider settings, docs | Done | Parent-only `pageMeta` + lazy element describe; stable prompts/tools/terse JSON; explicit Claude/Codex effort (`medium`, env override) and Ollama temperature; panel wait label; docs updated with tools, traces, benchmarks, limitations | `src/zen/devspace/ai/harness/server.mjs`, `DevSpaceAIPanel.sys.mjs`, docs |
| 2026-12-15 | 1 | Acceptance gate + verification | Done | Matched 25-task lab 25/25: median 241→95 ms (2.54x), observation tokens/step 235.9→110.7 (-53.1%), snapshot 5.4→4.1 ms, settle 3,308→1,014 ms, safety 0. Live 5-task 5/5: turns 48→20, screenshots 3→0, snapshot bytes 31,636→4,799, total 126.8→94.1 s. Lint 0, typecheck passed, tokens passed, Node 31/31, mochitest 205 passed/0 failed/5 todo; screenshot cache 2 captures→1 hit + redaction metadata on built preview | Phase 1 commit (this push); `artifacts/devspace-benchmark-phase1.*`, `artifacts/devspace-live-benchmark-phase1.*`, `artifacts/screenshot-cache-smoke.json` |
| 2026-12-15 | 2 | Secure batch actions + assertions | Done | `browser_act` DSL/executor, per-step policy, approvals/handoffs, assertions, idempotency, structured failures + DOM delta/screenshot artifact, semantic locator fallback, traces/receipts. Long form: 15 turns/38.97s sequential -> 1 turn/14.998s batch (2.6x). | `harness/server.mjs`, `DevSpaceAgentChild.sys.mjs`, `harness/mcp-server.mjs`, `artifacts/long-*.json` |
| 2026-12-15 | 3 | Takeover/return + checkpoints + receipts | Done | Sensitive-field handoff card/Take over/Hand back, checkpoint files + review-resume draft, proof receipts/timeline, secret redaction. Empty-password handoff verified; secret scan clean; receipts verified. | `harness/server.mjs`, `DevSpaceAIController.sys.mjs`, `DevSpaceAIPanel.sys.mjs`, `devspace.css`, `artifacts/batch-handoff-empty.json` |
| 2026-12-15 | 4 | Local Flows | Done | Compile verified batches to versioned Flow specs, panel Flow library/review/edit, zero-LLM runner, deterministic semantic self-heal with side-effect approvals, export/import. Three flows verified in 0.647-1.066s, 0 turns. | `harness/server.mjs`, `DevSpaceAIPanel.sys.mjs`, `artifacts/flow-suite-task2.json`, `artifacts/flow-heal-task3.json` |
| 2026-12-15 | 5 | Memory + parallel read + inbound read tools | Done | SQLite local project memory with cited search/export/delete/isolation, parallel background-tab cited reads, MCP memory/flow/parallel tools. High-latency parallel test 32.0s vs 30.7s per sequential page. | `harness/server.mjs`, `DevSpaceAIBridge.sys.mjs`, `harness/mcp-server.mjs`, tests |
| 2026-12-15 | 6 | UX/hardening/docs/final verification | Done | Receipts telemetry, Flow/memory/checkpoint UI, snapshot provenance, alt-text injection fixture, final 25-task security 25/25 safety 0, docs/benchmark table updated, lint/typecheck/tokens/Node 31/browser 205 green. | all phase files; final commit |
| 2026-12-15 | 7 | Production AI setup and limits | Done | `settings.json` v2, provider setup/readiness + install/sign-in copy commands, custom paths/Ollama URL, disable, custom ACP engines, per-provider model/reasoning, six bounded task limits, health contract, 31 Node tests + browser settings UI test. | harness settings/controller/panel/CSS/tests/docs |
| 2026-12-16 | 8 | Project Home redesign + lifecycle reliability | Done | Removed duplicate rail/switcher/tool grid; added Project Pulse, latest snapshot restore, AI activity, archive/restore/relink, serialized post-cache reconciliation, transactional create rollback, separate clear/delete, new-tab preference. Real Zen workspace deletion and rollback tests pass; 31 Node + 205 browser tests green. | `DevSpaceWindow.sys.mjs`, `DevSpaceStore.sys.mjs`, `DevSpaceUtils.sys.mjs`, `DevSpaceAIController.sys.mjs`, CSS, tests, docs |
| 2026-12-16 | 9 | Pane layout convergence | Done | Stable AI dock in `#zen-tabbox-wrapper`; all panes 20 px four corners + 8 px gutter; gutter splitter; closed/docked/overlay state machine; removed reparenting, inline Home bounds, layout observers, and Zen sidebar mutations; width clamp/persist/restore. Browser geometry tests + live audit pass (205 browser tests). | `DevSpaceAIController.sys.mjs`, `DevSpaceWindow.sys.mjs`, `devspace.css`, tests, `DEVSPACE_PANE_LAYOUT.md` |


---

## 8. Metrics Log

Record measured benchmark snapshots here.

| Date | Commit | Corpus version | Tasks | Success | Median latency | p90 latency | Model turns | Prompt tokens | Completion tokens | Cost proxy | Screenshots | Safety failures | Notes |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 2026-12-15 | `2788225f` + baseline trace | lab v1 | 25 | 25/25 | 241 ms | 430 ms | n/a (scripted) | 11,796 snapshot tokens (235.9/step) | n/a | n/a | 0 (actor lab) | 0 | Matched 25-task actor lab baseline; snapshot median 5.4 ms, settle 3,308 ms, total 4,667 ms, 50 calls (0 delta) |
| 2026-12-15 | Phase 1 commit (this push) | lab v1 | 25 | 25/25 | 95 ms | 227 ms | n/a (scripted) | 4,981 snapshot tokens (110.7/step, -53.1%) | n/a | n/a | 0 (actor lab) | 0 | 2.54x median; snapshot median 4.1 ms, settle 1,014 ms, total 2,791 ms; 45 calls (15 delta), 19,888 bytes (-57.8%) |
| 2026-12-15 | `2788225f` + baseline trace | live v1 | 5 | 5/5 verified | 18,227 ms | 60,726 ms | 48 | 1,221,097 | 2,866 | $0 (provider-reported) | 3 | 0 | Live Codex baseline: total 126,774 ms; snapshots 21 / 31,636 bytes; 0 approvals; verification 5/5 after expectation rescore |
| 2026-12-15 | Phase 1 commit (this push) | live v1 | 5 | 5/5 verified | 18,826 ms | 24,640 ms | 20 | 780,494 | 1,253 | $0 (provider-reported) | 0 | 0 | Total 94,127 ms; snapshots 11 (4 delta) / 4,799 bytes; live median noisy due provider latency; 0 approvals; verification 5/5; cache smoke 2 captures → 1 hit, 1 redacted field |
| 2026-12-15 | Phase 2 commit | long-form batch v1 | 2 | 2/2 | 14,998 ms batch / 38,972 ms sequential | n/a | 1 batch / 15 sequential | 77,488 batch / 486,981 sequential | 421 / 677 | $0 | 0 | 0 | 2.6x wall, 93% fewer turns; selectors + assertions verified |
| 2026-12-15 | Phase 3 commit | handoff v1 | 1 | 1/1 verified | 17-21 s | n/a | 1-2 | n/a | n/a | $0 | 0 | 0 | Empty-password handoff; 3 state transitions; secret absent traces/audit/receipts |
| 2026-12-15 | Phase 4 commit | Flow v1 | 3 | 3/3 verified | 647-1,066 ms | n/a | 0 | 0 | 0 | $0 | 0 | 0 | Zero-model Flows: form, localhost verify, invoice; self-heal + failed-flow guard verified |
| 2026-12-15 | Phase 5 commit | parallel/memory v1 | 4 pages | 4/4 cited | 32.0 s parallel (30 s latency) | n/a | 1-2 | n/a | n/a | $0 | 0 | 0 | Four 30.7 s sequential navigations vs 32 s parallel; fast-local 1.6x; memory isolation tests pass |
| 2026-12-15 | Phase 6 commit | lab v1 | 25 | 25/25 | 92 ms | 249 ms | n/a | 5,208 snapshot tokens (115.7/step) | n/a | n/a | 0 lab | 0 | Final matched lab: 2.62x baseline median, snapshot 5.0 ms, settle 1,020 ms; security 25/25 |
| 2026-12-15 | Phase 7 commit | settings v2 | 31 Node + browser settings UI | all pass | settings test suite | n/a | n/a | n/a | $0 | 0 | 0 | Defaults 80/15/40/40/4/3; hard ceilings 500/180/200/100/8/4; provider setup visible and copyable; custom/disabled/path cases covered |
| 2026-12-16 | Phase 8 commit | lifecycle/Home | 31 Node + 205 browser | all pass | browser mochitest + built smoke | n/a | n/a | n/a | $0 | 0 | 0 | Deleted Zen workspace -> project archived, no ghost; restore creates workspace and keeps resources; failed metadata write rolls back workspace; new-tab preference off leaves native tabs |
| 2026-12-16 | Phase 9 commit | pane layout | 205 browser + live geometry audit | all pass | 8 px gutter; equal 20 px corners; overlay 8 px insets; restored width exact | n/a | n/a | n/a | $0 | 0 | 0 | Stable parent across docked/overlay/closed; Zen sidebar state unchanged; monotonic close frames; 31 Node tests |


---

## 9. Decision Log

| Date | Decision | Reason | Impact |
| --- | --- | --- | --- |
| 2026-12-15 | Start with Phase 1; execute Phase 0 measurement as mandatory Step 1.0 inside Phase 1 | User wants next work to start with Phase 1, while measure-first remains required | Phase 1 cannot be accepted without baseline trace/report |
| 2026-12-15 | DOM-first, screenshot-as-exception | Screenshot latency/context cost; DOM is compact and actionable | Shapes Phases 1, 2, 4 |
| 2026-12-15 | Constrained action DSL, no arbitrary JS | Security boundary and reliable batching | Shapes Phases 2 and 4 |
| 2026-12-15 | Compiled local Flows are the primary 20x feature | Only path to zero-model-call repeat work | Phase 4 flagship |
| 2026-12-15 | Local project-scoped memory and Flows, no cloud by default | Portability/privacy differentiation vs Comet/Chrome/Atlas | Phases 4–5 |
| 2026-12-15 | Compact snapshot wire format (rect arrays, omitted defaults, changed-only delta entries, short delta flags) | Snapshot payload dominated context; readable field names still preserved for identity/state/selector | Cuts observation tokens/step 53%; Phase 2 DSL must consume compact refs/deltas |
| 2026-12-15 | Event-driven settle with adaptive per-origin quiet window + busy/resource signals (no browser network-idle API) | Removes fixed 120–400 ms sleeps while staying robust to async DOM updates | Settle wait -69%; document heuristic limits; tests/fixtures keep churn case |
| 2026-12-15 | Smart vision: DOM-first, screenshots exception path, per-task viewport cache disabled for dynamic surfaces | Saves capture latency and model screenshot calls without skipping visual-only targets | Live screenshots 3→0; cache smoke 2→1 hit; canvas/WebGL still supported |
| 2026-12-15 | Keep harness warm; provider CLIs per-task cold start; persistent ACP sessions deferred | Claude Code/Codex integrations are one-shot CLIs and ACP reuse needs cross-task session isolation review; startup is now traced | Provider startup visible in traces; revisit in later performance pass |
| 2026-12-15 | Explicit provider effort default `medium` (env overrides) | A low-effort trial showed no wall-time gain and more turns/tokens in the live sample; explicit medium avoids accidental high defaults | Accuracy preserved; benchmark config documented |
| 2026-12-15 | Matched benchmark reuses one fixture tab and starts timer after initial fixture setup | New-tab setup/teardown masked observation-loop latency; live runner already starts after page open | Baseline and Phase 1 compared with identical runner; raw v1 baseline retained in history/report |
| 2026-12-15 | Batch DSL is executed by approved actor segments; one model tool call replaces a tool-per-step loop | Preserves per-step policy while cutting model turns and browser round trips | 2.6x long-form wall, 93% fewer turns |
| 2026-12-15 | Sensitive fills become Take over/Hand back instead of model-supplied approval typing | Keeps passwords/payment/OTP values out of model-visible tool results/traces | Empty-password handoff verified clean |
| 2026-12-15 | Flow self-heal is deterministic via role/name fallback; side-effect fallback requires approval and versions the Flow | Avoids blind agent rewrites of side-effect steps | Selector drift healed with explicit approvals; failure guard verified |
| 2026-12-15 | Memory uses a local SQLite term index because this Node build lacks FTS3/4/5; citations and strict project/identity scoping are mandatory | Keeps memory fully local without adding dependencies or leaking projects | Search/export/delete/isolation tests pass |
| 2026-12-15 | Parallel read uses bounded background tabs in the task container/workspace, read-only snapshots, no writes | Safe fan-out with citations; writes stay single-owner/approval-gated | Latency benefit grows with site latency; fast local setup overhead dominates |
| 2026-12-15 | Crash-time provider replay remains review-first (checkpoint draft) rather than automatic | Avoids duplicate submissions after unknown crash state | Documented follow-up; no false auto-resume claim |
| 2026-12-15 | Provider authentication stays in each provider CLI; DEVSPACE shows install/sign-in commands and never stores built-in API keys | Preserves the existing no-key privacy model and avoids a new secret store | Provider setup card, copy commands, readiness checks |
| 2026-12-15 | Task limits are user preferences with hard harness ceilings, stored in versioned settings.json | Removes hidden hardcoded limits without letting a hand-edited file disable safety | Defaults preserved; clamping/migration tests pass |
| 2026-12-15 | Custom binary paths and custom ACP commands fail closed with visible provider errors | Prevents silent fallback to a different executable and makes misconfiguration diagnosable | Invalid path/custom command tests pass |
| 2026-12-16 | Zen workspace is authoritative for workspace existence; DEVSPACE project metadata is archived rather than deleted when it has user data | Removes deleted-space ghosts without losing resources/snapshots/AI project data | Archive/restore/relink model, recovery UI, external deletion test |
| 2026-12-16 | One Project Home surface, no duplicate workspace rail/switcher | Zen already owns workspace navigation; dashboard should add project context, not duplicate chrome | Removed rail/popover/tool grid; Home renders one active project |
| 2026-12-16 | Serialize workspace reconciliation and wait for post-cache `ZenWorkspacesUIUpdate` | `ZenWorkspaceDataChanged` fires before Zen's workspace cache updates, causing stale sync | External deletion and creation converge; race-free state |
| 2026-12-16 | Viewport/Home/AI panes share one radius policy and one real gutter; AI panel remains a stable child of `#zen-tabbox-wrapper` | Attached panes with square right corners caused visual glitches; DOM reparenting reset layout/focus and fought observer geometry | Equal 20 px corners, 8 px+ gutter, overlay card, no reparenting |
| 2026-12-16 | One layout state machine (`closed`/`docked`/`overlay`) with `transitionend` and one width variable; remove ResizeObserver width saves and inline Home bounds | Hardcoded timers and dual geometry systems produced jitter and stale widths during transitions | Smooth monotonic open/close, Home follows viewport in same pass, saved width restored after resize |


---

## 10. Risks and watch items

- **DOM shortcuts regress canvas/visual/cross-origin pages** — keep vision/coordinate
  fallback and explicit limits in observations.
- **Batch approvals hide sensitive actions** — per-step policy evaluation, approval envelope,
  stop-before-sink behavior, red-team tests.
- **Flow brittleness** — semantic locators + versioned self-heal + approval for side-effectful
  updates; never silently mutate submits/payments.
- **Aggressive speed causes faster failure** — settle/assertions and matched-correctness eval
  are mandatory; never optimize raw I/O alone.
- **Provider differences** — feature-detect engine capabilities; keep tool schema stable;
  prefer warm/persistent sessions where available; local Ollama path must remain functional.
- **Local memory leakage** — strict project/identity scoping, local-only index, export/delete,
  no secrets.
- **Scope creep** — do not build consumer-browser vanity features; stay focused on fast,
  safe, reusable project workflows.
- **Build environment** — existing cleaned build/disk issues are separate; the runnable
  `dist/bin` build must remain usable after source changes.

---

## 11. Immediate next-session checklist (Phase 1 kickoff — completed)

- [x] Read this plan and existing DEVSPACE AI/security/UI docs.
- [x] Inspect current harness/server/MCP/bridge/actor/controller/panel code and the preview
      profile.
- [x] Implement Phase 0 trace spans + bounded trace storage.
- [x] Create 25-task corpus fixtures/runner and capture baseline metrics.
- [x] Record baseline in Metrics Log and mark Phase 0 complete.
- [x] Implement Phase 1.1 compact interactive DOM index.
- [x] Continue Phase 1.2 → 1.7 in order, checking off each step as it is wired and verified.
- [x] Run Phase 1 acceptance gate, update docs + this file, commit/push, and mark Phase 1
      complete before touching Phase 2.

### Current active marker

**All planned phases 0-9 are implemented and recorded. No phase is locked.** Optional follow-ups:
direct HTTP API providers with a dedicated secret store, automatic provider CLI installation,
background model-catalog refresh, automatic crash-time provider replay, WebMCP detector, recurring
Flow scheduler, manual event recorder, native browser sidebar restyling, pane token settings,
console/network diagnostics, and higher-scale parallel latency validation. Start only with explicit
owner approval and preserve the benchmark/receipt/trace evidence.
