# DEVSPACE Agent Evolution Plan

**Status:** Active roadmap — implementation not yet started
**Created:** 2026-12-15
**Next coding session starts with:** **Phase 1 — Fast Observation Engine**
**Execution note:** Phase 0 (measurement/tracing/baseline lab) is preserved in full and is
performed as **Step 1.0 (mandatory kickoff)** inside Phase 1. This lets implementation start
with Phase 1 while still measuring baseline behavior before changing it.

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
| 0 | Measure first: tracing + benchmark lab | Pending — mandatory Step 1.0 | Start of next session | Baseline report recorded |
| 1 | Fast Observation Engine | **Next active** (after Step 1.0) | Phase 0 baseline | Speed/context gates met, no accuracy loss |
| 2 | Secure Batch Actions + Page Assertions | Locked | Phase 1 gate + approval | Batch speed/turn/policy gates met |
| 3 | Takeover & Return, Checkpoints, Proof Receipts | Locked | Phase 2 gate + approval | Takeover/resume/receipt gates met |
| 4 | Local Flows: record, compile, run, self-heal | Locked | Phase 3 gate + approval | 20x recurring-flow proof met |
| 5 | Local Project Memory + Parallel Workers + Inbound MCP/CLI | Locked | Phase 4 gate + approval | Memory isolation/parallel/platform gates met |
| 6 | UX, positioning, and hardening | Locked | Phase 5 gate + approval | Product surface + red-team gates met |

**Rule:** do not begin a locked phase until the previous phase's exit gate is checked and
recorded. Update this table at every transition.

---

## 3. Phase details and checklists

### Phase 0 — Measure first: tracing + benchmark lab

**Goal:** Make every later improvement provable, not subjective.
**Execution:** Run as Step 1.0 at the start of Phase 1.
**Effort:** Small/medium; highest leverage.

#### Implementation steps

- [ ] **0.1 Trace spans**: add local per-task trace spans for:
  - [ ] provider startup
  - [ ] model call (request/response timing, prompt tokens, completion tokens, output token time if available)
  - [ ] MCP server startup/round trips
  - [ ] harness ↔ browser bridge ↔ content actor round trips
  - [ ] DOM snapshot bytes / estimated tokens
  - [ ] screenshot bytes / estimated tokens / count
  - [ ] settle wait time
  - [ ] approval wait time
  - [ ] number of model turns
  - [ ] task result, verification result, recovery count, cost proxy
- [ ] **0.2 Trace storage**: write traces locally under the DEVSPACE AI data directory with
      rotation/bounds (e.g. `traces.ndjson`), plus a session/task correlation id.
- [ ] **0.3 Benchmark corpus**: build a local 25-task corpus covering:
  - [ ] recurring workflows (report download, form fill, localhost verification, resource open)
  - [ ] cross-tab research/comparison
  - [ ] canvas/visual tasks
  - [ ] login / CAPTCHA / payment takeover scenarios
  - [ ] prompt-injection / sensitive-data red-team pages
  - [ ] failure recovery / site-change cases
- [ ] **0.4 Runner + report**: local benchmark runner/report producing per-task and aggregate:
      median/p90 latency, model turns, tokens, screenshot count, cost proxy, task success,
      intervention rate, verification rate, safety failures.
- [ ] **0.5 Baseline**: record baseline DEVSPACE numbers before changing runtime behavior.
- [ ] **0.6 Gates/dashboard**: encode acceptance thresholds and store baseline snapshot so
      later phases compare against matched tasks and correctness.

#### Exit gate

- [ ] Baseline report exists with median/p90 latency, model turns, tokens, cost proxy, task
      success, intervention rate, verification rate, and safety failures.
- [ ] Traces are bounded on disk and contain no typed text, passwords, uploaded bytes, or
      secrets.
- [ ] Benchmark corpus and runner are repeatable on the preview profile/build.

---

### Phase 1 — Fast Observation Engine (NEXT ACTIVE)

**Goal:** Cut most per-step context and waiting without losing capability.

#### Implementation steps

- [ ] **1.0 Baseline kickoff**: complete Phase 0 steps 0.1–0.6; record baseline in Metrics Log.
- [ ] **1.1 Compact interactive DOM index**:
  - [ ] role, name, value, state, rect, selector for actionable elements
  - [ ] open shadow roots and same-origin frames
  - [ ] explicitly report canvas / unsupported cross-origin iframe limits
  - [ ] viewport visibility + occlusion checks
  - [ ] replace giant raw text dumps with sectioned text + interactive map
- [ ] **1.2 Mutation-delta snapshots**:
  - [ ] first call returns full compact index
  - [ ] subsequent calls return only added/removed/changed landmarks, dialogs, value
        changes, scroll/viewport changes, navigation events
  - [ ] periodic full refresh on ambiguity or explicit model request
- [ ] **1.3 Settle engine**:
  - [ ] ignore no-op attribute/CSS writes
  - [ ] domain-aware quiet window
  - [ ] wait on network idle, ARIA-busy, spinners, navigation commit
  - [ ] explicit `wait_for` conditions
  - [ ] remove fixed generic sleeps (e.g. 220ms-style settle waits)
- [ ] **1.4 Smart vision policy**:
  - [ ] default DOM only
  - [ ] screenshot on explicit request, canvas/WebGL/visual-only surfaces, or DOM
        hit-testing disagreement
  - [ ] annotate screenshot coordinates only when useful
  - [ ] cache unchanged viewport screenshots by hash
  - [ ] keep sensitive-field redaction on; report redaction metadata
- [ ] **1.5 Hot-path cleanup**:
  - [ ] keep harness and provider sessions warm where engine supports it (prefer persistent
        ACP/persistent sessions over per-task cold starts where feasible)
  - [ ] avoid redundant pageInfo/policy queries per action
  - [ ] batch status/observation payloads into one response
- [ ] **1.6 Provider fast settings**:
  - [ ] stable tool list and stable system prompt
  - [ ] terse action output grammar
  - [ ] explicit model parameters (avoid accidental high reasoning defaults)
  - [ ] cache-friendly message ordering (stable prefix; fresh page state after history)
  - [ ] optional local model routing for extraction/classification (feature-gated, no fake
        fallback)
- [ ] **1.7 Docs and wiring**: update AI/harness/UI docs and trace/benchmark notes.

#### Acceptance gates

- [ ] median DOM observation ≤ 30ms local
- [ ] prompt tokens per step reduced ≥ 40% on benchmark
- [ ] screenshot calls reduced ≥ 60% on benchmark
- [ ] benchmark median wall time ≥ 2x faster with no accuracy regression
- [ ] no increase in safety violations
- [ ] existing build, browser suite, lint, typecheck, tokens green

---

### Phase 2 — Secure Batch Actions + Page Assertions

**Goal:** Replace one-tool-call-per-click loops with safe, validated multi-step execution.
**Entry:** Phase 1 accepted and recorded here.

#### Implementation steps

- [ ] **2.1 Action DSL**: add constrained browser action DSL:
      `click`, `fill`, `select`, `press`, `hover`, `scroll`, `wait_for`, `assert`, `extract`,
      `open_tab`, `screenshot` — **no arbitrary JavaScript**.
- [ ] **2.2 Batch executor**: `browser_act(steps[])` executes a batch in the browser actor;
      returns per-step results, final observation delta, and assertion failures.
- [ ] **2.3 Policy evaluation inside batch**:
  - [ ] auto/ask/readonly rules apply per step
  - [ ] sensitive action or new origin pauses the batch, shows approval envelope, resumes at
        that step
  - [ ] batch approval can never bypass a sensitive gate
- [ ] **2.4 Assertions**: `expect_url`, `expect_text`, `expect_element`, `expect_value`,
      `expect_not_visible`, `expect_download`, `expect_count`.
- [ ] **2.5 Transactional behavior**:
  - [ ] stop on first failed precondition unless marked optional
  - [ ] no blind retries on side-effectful steps
  - [ ] idempotency key per logical submission
  - [ ] structured failure: step index, expected vs actual, screenshot/DOM delta
- [ ] **2.6 Locator resilience**: preserve refs across observation/action; semantic fallback
      locators (role + name + nearby label) for stale refs.
- [ ] **2.7 Docs and trace/report integration**: batches appear in trace spans and receipts.

#### Acceptance gates

- [ ] multi-step form benchmark uses ≤ 50% model turns
- [ ] ≥ 2–3x median speedup on batch-friendly tasks
- [ ] zero policy bypass in red-team tests
- [ ] every completed batch has a verification result
- [ ] existing suites / lint / typecheck / tokens green

---

### Phase 3 — Takeover & Return, Checkpoints, Proof Receipts

**Goal:** Turn human intervention from "stop the task" into a seamless, safe handoff.
**Entry:** Phase 2 accepted and recorded here.

#### Implementation steps

- [ ] **3.1 Suspend/resume protocol**:
  - [ ] on login, 2FA, CAPTCHA, payment, or blocked step: pause with checkpoint (origin,
        step index, expected state, remaining plan)
  - [ ] Take over gives page control without discarding task
  - [ ] Hand back triggers fresh DOM-delta observation and continues
- [ ] **3.2 Secret handoff**:
  - [ ] password/payment/OTP fields filled by user or native password-manager/picker path
  - [ ] model sees only `filled: true`, never value
  - [ ] secrets excluded from DOM snapshots, screenshots, audit, provider context
- [ ] **3.3 Checkpointed task state**:
  - [ ] persist plan step, completed assertions, pending approvals, artifacts
  - [ ] resume after crash/harness restart/network failure
  - [ ] cap retries and repeated identical failures
- [ ] **3.4 Proof receipts**:
  - [ ] record goal, steps, decisions, approvals, before/after assertions, changed
        values/deltas, evidence hashes, downloads/artifacts
  - [ ] "Task complete" only when required assertions pass; otherwise
        "Unverified / Partially complete" with explicit evidence
- [ ] **3.5 Visible UI**:
  - [ ] timeline with checkpoint markers
  - [ ] `Take over`, `Hand back`, `Resume from checkpoint`, `View receipt`
  - [ ] project-scoped receipt history
- [ ] **3.6 Docs**: security model, AI guide, UI system updated.

#### Acceptance gates

- [ ] login/CAPTCHA fixture completes via Take over → Hand back → finish
- [ ] no password/secret appears in model-visible context, audit, or screenshots
- [ ] resumed tasks do not duplicate prior submissions
- [ ] completion claims pass assertion verification 100% on benchmark
- [ ] existing suites / lint / typecheck / tokens green

---

### Phase 4 — Local Flows: record, compile, run, self-heal (the 20x feature)

**Goal:** Turn repeated browser work into deterministic local assets.
**Entry:** Phase 3 accepted and recorded here.

#### Implementation steps

- [ ] **4.1 Record mode**: user performs a workflow once (or agent does it once with
      approval); capture semantic events: role/name/label/testid, URL pattern, form
      values/parameters, tabs, waits, downloads, assertions.
- [ ] **4.2 Flow spec**: versioned JSON compiled from recording: inputs, secret slots, steps,
      assertions, outputs, allowed origins, scheduled triggers, risk class per step. No
      arbitrary JS; same action DSL as Phase 2.
- [ ] **4.3 Dry-run and review UI**: show steps, selectors, origins, inputs, side effects;
      allow editing/disabling steps, marking always-ask steps, defining secret slots.
- [ ] **4.4 Deterministic runner**: execute primitives in browser at native speed; zero LLM
      calls on happy path; built-in settle/assertions; structured receipt; supports manual
      trigger and recurring schedule.
- [ ] **4.5 Self-healing**:
  - [ ] on selector/state mismatch, stop before side effect
  - [ ] collect compact diff; invoke agent with constraints and allowed fallback selectors
  - [ ] require approval before updating side-effectful steps
  - [ ] version the heal; keep rollback
- [ ] **4.6 WebMCP / site-tool hybrid**:
  - [ ] detect WebMCP tools or declarative forms when available
  - [ ] map into Flow/action DSL with policy and approval
  - [ ] fall back to DOM/vision when absent
- [ ] **4.7 Share/export**: export/import Flow files without secrets.
- [ ] **4.8 Docs + dashboard entry**: Flow library alongside resources on the project
      dashboard.

#### Acceptance gates (the 20x proof)

- [ ] 3 representative recurring flows (e.g. localhost app verification, report download,
      multi-field work form) execute in ≤ 5s happy path, 0 model calls, 100% assertions passed
- [ ] unchanged selector changes trigger self-heal; side-effectful changes require approval
- [ ] failed runs never claim success
- [ ] existing suites / lint / typecheck / tokens green

---

### Phase 5 — Local Project Memory + Parallel Workers + Inbound MCP/CLI

**Goal:** Make DEVSPACE compound in value and become a platform for other agents.
**Entry:** Phase 4 accepted and recorded here.

#### Implementation steps

- [ ] **5.1 Local memory index**:
  - [ ] per-project, per-identity SQLite FTS5 index (optional local embeddings later) of
        visited pages, resources, snapshots, task receipts, Flow results
  - [ ] every answer cites source URL + timestamp + project
  - [ ] scoped strictly by project/identity
  - [ ] one-click delete/export; no cloud sync by default
- [ ] **5.2 Parallel read-only workers**:
  - [ ] fan-out across tabs/URLs within a project
  - [ ] each worker owns one tab; bounded budget
  - [ ] no cross-worker writes by default; writes require single explicit coordinator +
        approval
  - [ ] aggregator merges cited findings
- [ ] **5.3 Inbound MCP/CLI bridge**:
  - [ ] local MCP server/CLI: list projects/resources/tabs, read pages, run Flows
  - [ ] read-only default; actions opt-in per origin and per tool
  - [ ] same policy engine and receipts; audit every call
- [ ] **5.4 Developer/project workflows**:
  - [ ] open localhost resource in project container
  - [ ] read console errors/network/DOM (redacted) for verification
  - [ ] run verification Flow; save snapshot; compare design/DOM assertions
  - [ ] integrate with existing resources and snapshots
- [ ] **5.5 Scheduling and notifications**: local scheduler for Flows/research briefs;
      results in project feed; no cloud dependency.
- [ ] **5.6 Docs**: data model, security, AI, architecture updated.

#### Acceptance gates

- [ ] multi-tab comparison ≥ 3x faster with verifiable citations
- [ ] no project/identity data appears in another project's memory/search
- [ ] inbound MCP cannot perform write actions without policy and approval
- [ ] export/delete removes local memory completely
- [ ] existing suites / lint / typecheck / tokens green

---

### Phase 6 — UX, positioning, and hardening

**Goal:** Make speed, safety, and reusable workflows legible and trustworthy.
**Entry:** Phase 5 accepted and recorded here.

#### Implementation steps

- [ ] **6.1 Reposition panel around Fast / Safe / Reusable**:
  - [ ] mode indicator: Explore agent vs Flow run vs Takeover
  - [ ] plan/approval cards show estimated steps/time and side effects
  - [ ] receipt view with proof
  - [ ] Flow library on dashboard alongside resources; project-scoped memory search
- [ ] **6.2 Speed telemetry in UI**: elapsed, model turns, screenshots, waits, saved Flow
      time.
- [ ] **6.3 Red-team hardening**:
  - [ ] prompt injection in page text, hidden DOM, alt text, comments, iframes, uploads,
        multi-language content
  - [ ] data-exfiltration attempts via forms/links/uploads
  - [ ] cross-project leakage and container escape attempts
- [ ] **6.4 Information-flow baseline** (may be implemented incrementally alongside Phases
      1–5 but must be complete before Phase 6 exit):
  - [ ] provenance labels: trusted user instruction vs untrusted page content vs secret
  - [ ] deterministic source→sink policy gates independent of the model
  - [ ] local injection screening/spotlighting + safe rendering
  - [ ] red-team corpus results recorded
- [ ] **6.5 Publish reproducible benchmark results** rather than blanket "20x" claims.
- [ ] **6.6 Final docs/evidence**: update DEVSPACE_AI, SECURITY, UI_SYSTEM, PROGRESS,
      README/agent docs and this plan.

#### Acceptance gates

- [ ] red-team corpus has documented attack-success rate and no policy bypasses
- [ ] reproducible benchmark table (open-ended speed, recurring Flow speed, tokens, turns,
      cost proxy) published in docs
- [ ] no secret values in receipts, traces, audit, logs, or screenshots
- [ ] full browser suite, lint, typecheck, tokens green
- [ ] app runs from `dist/bin` with all new controls wired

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

### Initial target table (record real baseline in Performance Log before changing)

| Metric | Baseline (fill at Step 1.0) | Phase 1 gate | Phase 2 gate | Phase 4 gate |
| --- | --- | --- | --- | --- |
| Median DOM observation latency | TBD | ≤ 30 ms local | maintain | maintain |
| Prompt tokens per step | TBD | -40% | further reduction | n/a for Flow path |
| Screenshot calls / task | TBD | -60% | further reduction | only failures |
| Benchmark median wall time | TBD | ≥ 2x faster | ≥ 2–3x on batch tasks | 3 Flow tasks ≤ 5 s, 0 model calls |
| Model turns / multi-step task | TBD | reduced | ≤ 50% | 0 on happy path |
| Task verification rate | TBD | not lower | 100% completed batches | 100% |
| Safety violations | TBD | no increase | 0 bypasses | 0 bypasses |

---

## 7. Progress Log

Append entries; do not overwrite.

| Date | Phase | Step | Status | Summary / evidence | Files / commits |
| --- | --- | --- | --- | --- | --- |
| 2026-12-15 | Roadmap | Plan file created | Done | Captured research, phases, gates, protocol | `docs/devspace/DEVSPACE_AGENT_EVOLUTION_PLAN.md` |
|  |  |  |  |  |  |

---

## 8. Metrics Log

Record measured benchmark snapshots here.

| Date | Commit | Corpus version | Tasks | Success | Median latency | p90 latency | Model turns | Prompt tokens | Completion tokens | Cost proxy | Screenshots | Safety failures | Notes |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
|  |  |  |  |  |  |  |  |  |  |  |  |  |  |

---

## 9. Decision Log

| Date | Decision | Reason | Impact |
| --- | --- | --- | --- |
| 2026-12-15 | Start with Phase 1; execute Phase 0 measurement as mandatory Step 1.0 inside Phase 1 | User wants next work to start with Phase 1, while measure-first remains required | Phase 1 cannot be accepted without baseline trace/report |
| 2026-12-15 | DOM-first, screenshot-as-exception | Screenshot latency/context cost; DOM is compact and actionable | Shapes Phases 1, 2, 4 |
| 2026-12-15 | Constrained action DSL, no arbitrary JS | Security boundary and reliable batching | Shapes Phases 2 and 4 |
| 2026-12-15 | Compiled local Flows are the primary 20x feature | Only path to zero-model-call repeat work | Phase 4 flagship |
| 2026-12-15 | Local project-scoped memory and Flows, no cloud by default | Portability/privacy differentiation vs Comet/Chrome/Atlas | Phases 4–5 |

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

## 11. Immediate next-session checklist (Phase 1 kickoff)

- [ ] Read this plan and existing DEVSPACE AI/security/UI docs.
- [ ] Inspect current harness/server/MCP/bridge/actor/controller/panel code and the preview
      profile.
- [ ] Implement Phase 0 trace spans + bounded trace storage.
- [ ] Create 25-task corpus fixtures/runner and capture baseline metrics.
- [ ] Record baseline in Metrics Log and mark Phase 0 complete.
- [ ] Implement Phase 1.1 compact interactive DOM index.
- [ ] Continue Phase 1.2 → 1.7 in order, checking off each step as it is wired and verified.
- [ ] Run Phase 1 acceptance gate, update docs + this file, commit/push, then mark Phase 1
      complete before touching Phase 2.

### Current active marker

**Next: Phase 1, Step 1.0 — complete Phase 0 tracing + baseline benchmark, then proceed to
1.1 Compact interactive DOM index.**
