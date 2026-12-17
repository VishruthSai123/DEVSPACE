# DEVSPACE Progress

Updated: 2026-12-17

## Repository and baseline

- [x] Verified authenticated GitHub account and existing fork
      `VishruthSai123/DEVSPACE`.
- [x] Verified upstream repository, default branch `dev`, latest release
      `1.25.1b`, and MPL-2.0 license.
- [x] Added upstream remote and synchronized `dev` to
      `ecfa19fae0aeb3ff1028c1f69f79d73367d94026`.
- [x] Created `main`, `develop`, `upstream-sync/2026-12-09`, and
      `feature/devspace-foundation`; set fork default to `main`.
- [x] Pushed synchronized branches to the fork.
- [ ] Untouched upstream baseline build and launch — blocked on Firefox source
      extraction/bootstrap in this environment; status tracked in
      `DEVSPACE_BASELINE_BUILD.md`.
- [x] Installed Node dependencies, Visual Studio C++, Windows SDK, Rust,
      MozillaBuild, 7-Zip, and Python.
- [x] Engine-independent typecheck and DEVSPACE unit tests pass.
- [x] Local Windows x86_64 verification build, targeted lint, browser mochitest,
      and restart-persistence check pass.
- [ ] Release LTO build, signed installer, update verification, and full upstream
      test suite.

## Documentation

- [x] Repository audit
- [x] Feature/source map
- [x] Architecture
- [x] Data model
- [x] Security model
- [x] Licensing/compliance record
- [x] Third-party notices and source offer
- [x] Upstream strategy
- [x] Release checklist
- [x] Production hardening plan (`DEVSPACE_HARDENING_PLAN.md`)
- [x] Agent evolution roadmap (`DEVSPACE_AGENT_EVOLUTION_PLAN.md`) — active work starts at Phase 1 (with Phase 0 measurement kickoff)

## Product implementation

### Branding

- [x] DEVSPACE product config, app name, binary name, vendor, source links.
- [x] Original DEVSPACE mark/wordmark/private assets.
- [x] Generated Windows ICO, macOS ICNS, PNG and installer branding assets.
- [x] About page links and removal of Zen donation endpoints.
- [x] Rebranded Fluent strings with repeatable script.
- [x] New-tab dashboard brand surface.
- [x] Dashboard visual check in the built browser (dark theme).
- [x] Final dialog/light-theme visual review (dashboard, AI, settings, new
      project, project switcher).
- [ ] Installer identity verification in a built package.

### UI / UX

- [x] Audited Zen tokens, buttons, panels, library cards, settings typography,
      and icon manifests.
- [x] Rebuilt dashboard, rail, resource cards, tool cards, dialogs, project
      switcher, tab manager, identity/snapshot lists, and toasts on one
      self-contained DEVSPACE token set.
- [x] Replaced custom palette/font/gradient styling and emoji-style actions with
      the DEVSPACE neutral palette, Inter, one radius scale, and real Zen icons.
- [x] Project tiles use colored initials or existing custom glyphs.
- [x] Light and dark dashboard/modal renders inspected in the built browser.
- [x] Compact project-page geometry: 72 px Space rail with distinct initials
      and an active border, 86 px top bar (64 px content + 22 px titlebar
      inset), 24 px content padding, 960 px centered workspace, 36 px project
      glyph beside a 24 px title, metadata under the title, right-aligned
      actions, flexible resource column + 280 px recent panel.
- [x] One scale: 10.5/11.5/12.5/13/15/18/24 px type, 4/8/12/16/24/32 px
      spacing, 6/8/10/14/18/24 px radii, 14 px cards, 10 px controls, 8-10 px
      rows, 18 px dialogs, 20 px outer page corners, 2x2 tool cards, and a
      separated AI pane with matched four-corner radius.
- [x] Rebuilt the first-resource state as one solid card with real GitHub,
      Vercel, localhost, and Custom URL quick-connect actions; the header Add
      action appears only when resources exist.
- [x] Removed the global 40% rounding pass, mixed 6/7/9/12/18 px radii, the
      legacy override layer, gradients, blur, glow, shimmer, pulse, skeleton,
      and blinking-caret effects.
- [x] Fixed the browser-sidebar overlap: the dashboard measures the visible
      tabbox area, offsets itself beside an expanded Zen sidebar, and uses
      container queries on its real width. The project rail collapses and the
      page reflows when the sidebar or window changes; no clipping or
      horizontal scrolling.
- [x] Fixed the sidebar close path: enabling Zen compact mode on the dashboard
      clears the empty-tab guard and collapses the expanded sidebar, so the
      existing compact-mode toggle slides it fully to the left.
- [x] Stable AI dock (superseded legacy flush layout in Phase 9): a persistent
      flex track in `#zen-tabbox-wrapper` with a real 8 px+ gutter, equal 20 px
      four corners on viewport/Home/AI host, a gutter-only splitter, explicit
      closed/docked/overlay state machine, persisted draggable width, display
      clamp/restore on window resize, overlay card on narrow windows, and no
      DOM reparenting or Zen sidebar mutation. The welcome block is vertically
      centered and quick starts are bordered cards.
- [x] Zen-derived live color system: canvas, toolbar, rail, cards, borders, and
      text map to `--zen-main-browser-background`,
      `--zen-main-browser-background-toolbar`, `--zen-colors-secondary`,
      `--zen-colors-tertiary`, `--zen-colors-border`, and `--toolbox-textcolor`.
      Selection follows the user accent; creation/send use Zen's
      contrast-adjusted accent button. No DEVSPACE `color-scheme` override, so
      Zen light/dark mode and theme mods update the dashboard and AI in place.
- [x] Production AI hardening: live-origin approval cards, scoped Auto (site),
      sensitive-action confirmation (uploads, downloads, tab changes, resource
      opens, snapshots, sensitive fields), tab ownership refresh after
      navigation, container/workspace-scoped tab lists, provider model
      validation, 5 MB audit/history rotation, and clear history.
- [x] Agent canvas/desktop control and privacy: viewport-coordinate click, hover,
      and drag; visible cursor/target overlay for coordinate actions; `Take
      over` stop-and-focus control; per-site Allow/Deny policies with
      session/persistent scope; native file-picker uploads; screenshot
      redaction of password/payment/sensitive fields. Canvas pointer events,
      overlay rendering, viewport/full-page redaction, and picker open/cancel
      were verified in the built browser.
- [x] Dashboard wiring and hover polish: resource Open/Recent actions now create
      and select the target tab even when the tab is still on its initial
      `about:blank` document, immediately dismiss the dashboard, and never remain
      covered by it. Unlinked projects are repaired by creating and linking a
      workspace when switched or opened. Hover surfaces use one neutral
      `--devspace-card-hover` token and explicit text colors so the Open button
      keeps readable ink and a distinct border instead of the old light-on-grey
      hover state. Verified Supabase, Vercel, and unreachable Localhost opens plus
      switch-to-unlinked-project recovery in the built browser.
- [x] Resource card pin and overflow-menu actions; 1280/1100/760/560/380 px
      responsive behavior verified at 985 px and 500 px window widths. The Space
      rail stays compact at 72 px and hides at 560 px; the breadcrumb opens the
      project switcher, the omnibox takes a full row at 500 px, and the top bar
      wraps at 560/380 px without clipping. Quick-connect stacks and tool cards
      become one column at 500 px.
- [x] Clickable-text audit: project color controls and tab filter labelled;
      stale en-US locale pack refreshed; URL bar placeholder restored.
- [ ] Accessibility, forced-colors/high-contrast, and localization review.

### Projects / workspaces

- [x] Workspace-to-project mapping by native UUID.
- [x] Auto-adoption of existing workspaces.
- [x] Create/edit/delete/switch project.
- [x] Persistence, schema validation, backup/corruption recovery.
- [x] Schema v2 migration, startup/crash markers, automatic recovery snapshots.
- [x] Export/import, restore-backup, and reset flows with timestamped backups.
- [x] Last-opened metadata and active-project restore.
- [x] Sidebar project switcher and dashboard project rail.
- [x] Relink UI for an externally removed workspace.

### Identities

- [x] Native containers as identities.
- [x] Create/edit/delete with icon/color.
- [x] Default identity assignment.
- [x] Open resource with identity picker.
- [x] Deletion warning and native tab closing/site-data removal.
- [x] Identity badges in tab manager and URL bar indicator enabled.
- [x] Explicit "not a profile" documentation in UI.

### Resources

- [x] Full CRUD, categories, pinning, ordering, recent list.
- [x] Secure HTTP(S) URL validation.
- [x] Project association and identity-aware launch.
- [x] Dashboard filtering and launch behavior.
- [x] No third-party API tokens or network lookups.
- [x] UI drag-and-drop resource ordering (up/down remains for keyboard use).

### Command center

- [x] Existing Zen URL-bar command palette reused.
- [x] DEVSPACE commands added.
- [x] Dynamic project-resource search added.
- [x] Dashboard resource search and `Ctrl+Shift+Space` shortcut.
- [ ] Browser acceptance test of every command.

### Snapshots

- [x] Save URL/order/pinned/container/active-tab hints.
- [x] Sensitive query and fragment stripping.
- [x] Restore with native tab creation and container fallback.
- [x] Periodic snapshots and switch snapshots.
- [x] Snapshot manager.
- [x] Snapshot metadata persisted across a normal browser restart.
- [x] Restore hardening: pre-restore snapshot, open-before-close, identity
      fallback accounting, failed-URL accounting, active-index remapping.
- [x] Crash recovery: unclean-shutdown detection and automatic recovery
      snapshot.
- [ ] Snapshot restore and crash-recovery acceptance test.

### Tabs / resource management

- [x] Project filter, search, duplicate detection, identity display.
- [x] Pin/unpin, park/restore, close, native unload.
- [x] Bulk close/unload inactive, close duplicates.
- [x] Counts and sampled content-process memory where exposed.
- [x] No fabricated per-tab memory numbers.
- [x] Tab manager rendered project rows in the built browser.
- [x] Native unload uses `explicitUnloadTabs` and waits for the native
      `pending` state; API verified in the built engine.
- [x] Parked restore validates project/workspace/URL/identity, removes the
      record only after success, and supports bulk restore.

### Navigation safety

- [x] Redirect-loop warning with Stop action.
- [x] Existing safe-browsing, certificate, popup, permission and download paths
      preserved.
- [x] Compatibility & recovery report covers containers, two-container
      isolation, OAuth/SSO native behavior, downloads, popups/permissions,
      extensions, private windows, normal-window count, and native unload.
- [x] Private windows disable the dashboard and metadata writes by design;
      normal windows share the store and receive change notifications.
- [ ] OAuth regression test in a built browser.
- [ ] Manual popup/permission/download smoke tests.

## Test status

| Check | Result |
| --- | --- |
| `npm ci` | Passed |
| `npm run test:devspace` | 38/38 passed (includes voice VAD, WAV/router, local speech service, and policy-checked voice-turn tests) |
| `npm run typecheck` | Passed |
| `npm run tokens -- --check` | Passed |
| Targeted `mach lint zen/devspace` | 0 code errors; only clang-format setup failure |
| `mach lint -l eslint -l stylelint zen/devspace devspace tests` | 0 errors, 0 warnings |
| `mach configure` | Passed; targets Windows SDK 10.0.26100.0 |
| `mach build -j4` | Passed: local x86_64 binary and `xul.dll` produced; non-LTO verification override documented in `DEVSPACE_BUILD_VERIFICATION.md` |
| `npm audit` | 1 low build-time advisory |
| `npx surfer --version` | DEVSPACE 1.0.0 / Firefox 162.0 |
| Browser mochitests | Passed: `zen/tests/devspace` 274 passed, 0 failed, 6 todo (headless), including the reference layout, omnibox, quick-connect, Project Home without duplicate workspace rail/switcher, external workspace deletion archive, archive recovery, transactional create rollback, new-tab preference, dashboard resource-open dismissal, AI settings, AI empty/active state, approval origin/sensitive UI, coordinate takeover controls, site-policy controls, AI docked split geometry, long-chat transcript scrolling, live Zen theme inheritance, native AI sidebar layout, 160 ms transition, 86 px header alignment, overlay tokens, content-resize checks, voice mode/HUD/settings, final-only turn and barge-in, and fake-microphone capture start/release |
| Manual built-browser acceptance | Passed: project, resource, identity, snapshot, tab manager, preferences, restart persistence |
| Installer smoke test | Pending: NSIS/signing not configured |
| Release LTO build | Not yet run; required for release packaging |
| Update test | Blocked: no signed update host |

## Verified acceptance evidence

Recorded in `DEVSPACE_BUILD_VERIFICATION.md`:

- The built `devspace.exe` mounted the DEVSPACE dashboard and sidebar switcher.
- Creating a project created the matching native workspace; creating a resource
  and a Firefox container identity updated the dashboard and stored metadata.
- Saving a snapshot captured a live `http://127.0.0.1:8765/` tab URL.
- The tab manager rendered 3 project rows and the preferences dialog opened.
- Restarting with the same profile preserved projects, resources, identities,
  snapshots, and the active project in `state.json` plus `state.backup.json`.
- The reference project page was inspected in light and dark themes at
  1440×900. Live geometry uses a compact 72 px Space rail, an 86 px top bar
  (64 px content + 22 px titlebar inset), 24 px content padding, a 960 px
  centered workspace, a 280 px recent column, and a 2×2 tool-card grid.
- The page was rechecked at 985 px and 500 px window widths. At 985 px the
  Space rail stays compact, the top bar keeps one row, and tool cards stay 2×2.
  At 500 px the rail hides, the top bar wraps, the quick-connect actions stack,
  tool cards become one column, and the dashboard reports no horizontal
  overflow.
- With the Zen sidebar expanded at 980 px, the dashboard moved to its right
  edge, the Space rail stayed compact at 72 px, and the page remained fully
  visible. Collapsing the sidebar expanded the dashboard automatically; the
  before/after layout was verified through the live tabbox geometry.
- The AI dock was audited in the built browser at desktop and narrow widths.
  Opening it shrank the viewport over 160 ms with an 8 px gutter; viewport,
  Project Home, and AI host all rendered 20 px on all four corners; the splitter
  spanned exactly the gutter; closing restored the viewport width; and narrow
  windows switched to an overlay card with 8 px insets and a stable
  `#zen-tabbox-wrapper` parent. Opening/closing AI no longer toggled Zen sidebar
  compact/empty-tab state. Details and geometry are in
  `DEVSPACE_PANE_LAYOUT.md`.
- The resource overflow dialog was opened and all five actions remained
  present. The single radius scale was inspected across dashboard cards, rows,
  buttons, fields, badges, the project switcher, the edit dialog, the settings
  dialog, and the confirmation surface. The overlay pass also verified solid
  scrims, one popover shadow, and flat status/approval surfaces.
- The built preview migrated schema v1 metadata to v2, exposed Data & recovery
  and Compatibility reports in Settings, verified resource drag ordering with
  synthetic drag events, and incremented the crash counter after a forced
  close. A normal application quit kept the crash counter unchanged. Evidence:
  `devspace-settings-data.png` and `devspace-compatibility.png`.
- Dashboard screenshot: `docs/devspace/assets/devspace-dashboard.png`.
- Canvas control evidence: a live sandbox canvas received synthesized
  pointerdown/move/up and click events from coordinate actions, with the agent
  cursor/target overlay visible. Evidence:
  `devspace-agent-canvas-overlay.png`.
- Screenshot privacy evidence: viewport and full-page captures detected three
  sensitive fields and returned three opaque masks. Evidence:
  `devspace-screenshot-redaction.png`,
  `devspace-screenshot-redaction-full.png`.
- Agent control evidence: a real Codex task used a viewport screenshot and
  coordinate click at `(265, 279)`; the canvas received matching pointer events.
  An `Ask`-mode canvas click showed the approval and takeover row; `Take over`
  stopped the task with `You have control`. A session `Deny` site policy blocked
  a read-only page query with the expected policy error.
- Dashboard resource-open evidence: clicking Supabase and Vercel hid the
  dashboard synchronously and loaded the sites (`https://supabase.com/`,
  `https://vercel.com/`); an unreachable `localhost:3000` resource still opened a
  separate tab and never re-showed the dashboard. Switching to an unlinked
  project created and linked its workspace and rendered its resource card.
  Hover evidence: `devspace-dashboard-hover.png` (dark readable Open ink on a
  light card-hover row with a distinct control border).
- Final verification: lint 0, unit 38/38 (voice included), typecheck passed,
  token check passed, browser mochitest 274 passed with 0 failures (6 todo);
  voice workflow evidence is recorded in `DEVSPACE_VOICE.md`. Evidence:
  `devspace-dashboard.png`,
  `devspace-dashboard-light.png`, `devspace-dashboard-tablet.png`,
  `devspace-dashboard-tablet-light.png`, `devspace-dashboard-mobile.png`,
  `devspace-dashboard-mobile-light.png`, `devspace-ai-empty.png`,
  `devspace-ai-light.png`, `devspace-ai-tablet.png`,
  `devspace-ai-tablet-light.png`, `devspace-ai-mobile.png`,
  `devspace-ai-mobile-light.png`, `devspace-ai-chat-scroll.png`,
  `devspace-project-switcher.png`, `devspace-new-project.png`, and
  `devspace-settings-data.png`.

Still unverified: project rename/delete, two-container login separation,
snapshot restore, park/unload, duplicate grouping actions, OAuth, extensions,
downloads, bookmarks/history, private windows, light/dark review of every
secondary sheet, manual export/import/restore/reset, forced-crash recovery, and
release packaging. Native-picker open and cancel are verified; choosing and
uploading a real file remains a manual acceptance step. Screenshot redaction is
field-level and does not cover secrets painted into canvas/image/PDF/video or
cross-origin frames. The hardening implementation is recorded in
`DEVSPACE_HARDENING_PLAN.md`.

## Owner actions required

1. Provide/approve a DEVSPACE-owned signed update host and Authenticode
   certificate.
2. Approve the final commercial licensing/trademark position with counsel.
3. Add organization secrets for signing and release publication if CI packaging
   is required.
4. Perform the final brand/localization review.
5. Provide support/privacy URLs if the fork repository is not the permanent
   support surface.

No external action is claimed as completed in this document.

## AI browser

- [x] Firefox-native browser bridge (JSWindowActor snapshot/click/type/select/
      scroll/hover/drag/key, tabs, navigation, screenshots, upload/download,
      project/resource tools).
- [x] Snapshot traversal of open shadow DOM and same-origin iframes, with stable
      refs across those trees.
- [x] Viewport, full-page (tiled and capped), and element screenshots.
- [x] Right-side AI panel with a clean chat surface, inline execution trace,
      context strip, header menu, approvals, stop, compact provider/model/mode
      dropdowns, and resizable width.
- [x] Ongoing-work UI: collapsible trace, one active-step spinner, live elapsed
      timer, token streaming, flat placeholders, and reduced-motion support. No
      shimmer, pulse, skeleton animation, or blinking caret remains.
- [x] Secondary views (Plan & activity, Context, History, Audit) moved into a
      header menu with sheet navigation and back/Escape handling.
- [x] Local harness process with loopback HTTP + SSE and a per-launch token.
- [x] Claude Code engine using the existing local CLI login and strict MCP tool
      allowlist; provider errors surfaced with a billing/plan hint.
- [x] OpenAI Codex engine using the existing ChatGPT plan login, temporary
      `CODEX_HOME`, MCP browser tools, read-only sandbox, and JSONL events.
- [x] Google Antigravity engine using `agy acp`, Google account plan, ACP
      `session/new` MCP servers, streamed updates, and permission handling.
- [x] Google Gemini engine using `gemini --acp`, Code Assist or an optional
      AI Studio `GEMINI_API_KEY` from the environment, and ACP permissions.
- [x] GitHub Copilot, Cursor Agent, Qwen Code, and OpenCode presets using their
      official ACP servers.
- [x] OpenCode ACP model switching through `session/set_config_option` and
      read-only `plan` session mode.
- [x] Custom ACP engines through `<profile>/devspace/ai/acp-engines.json`.
- [x] Ollama engine with a local tool-calling loop.
- [x] Provider picker and Context provider list with installed/sign-in/ready
      status and setup hints.
- [x] Approval broker with allow-once, allow-for-task, and allow-for-site
      memory; read-only mode; auto mode; typed-text redaction.
- [x] Allowed-sites editor and normalized origin persistence.
- [x] Audit viewer with export to NDJSON and clear; task history with resume.
- [x] User-configurable task limits: tool calls (default 80), task minutes
      (default 15), model turns, batch steps, parallel URLs, and workers, with
      hard harness ceilings and a Restore defaults action.
- [x] Stdio MCP server for external MCP-capable agents.
- [x] Phase 1 Fast Observation Engine + Step 1.0 tracing/benchmark lab:
      bounded local `traces.ndjson` spans (provider startup, model usage, MCP
      round trips, bridge/actor/settle, snapshots/screenshots, approvals,
      recoveries, task summary) with no typed text/secrets; compact interactive
      DOM index with stable refs, sectioned text, canvas/cross-origin limits,
      occlusion checks; mutation-delta snapshots with periodic/forced full
      refresh; event-driven settle with busy/spinner/resource detection and
      adaptive per-origin quiet window, explicit `browser_wait_for`; DOM-first
      smart vision with per-task viewport screenshot cache and redaction/cache
      metadata; parent-only `pageMeta` policy lookup; explicit provider effort
      settings. Matched 25-task benchmark: 25/25 verified, 2.54x median wall
      time, observation tokens/step -53.1%, snapshot median 4.1 ms, settle -69%;
      live 5-task Codex suite verified 5/5 with screenshots 3→0, turns 48→20,
      snapshot bytes -85%; screenshot cache/redaction smoke passed. Details and
      artifacts in `DEVSPACE_AI.md` and `DEVSPACE_AGENT_EVOLUTION_PLAN.md`.
- [x] Phase 2 secure batch actions + assertions: `browser_act` DSL, per-step
      policy/approvals, idempotency, structured failures and screenshot artifacts,
      semantic locator fallback, trace/receipt integration. Long form: 15 turns /
      38.97s sequential -> 1 turn / 14.998s batch (2.6x).
- [x] Phase 3 Takeover & Return/checkpoints/receipts: human handoff card, Take
      over/Hand back/checkTarget, sanitized checkpoint files and review-resume
      draft, proof receipts with verified/unverified status, project receipt
      history. Empty-password handoff passed; secret scans clean.
- [x] Phase 4 local Flows: verified batches compile to versioned specs, editable
      Flow library, zero-model runner, deterministic self-heal with side-effect
      approvals, export/import, failed-run guard. Three flows verified in
      0.647-1.066s with 0 model turns.
- [x] Phase 5 local memory + parallel workers/microplatform: SQLite project memory
      with cited search/export/delete/isolation, four-page parallel read workers,
      read-only MCP tools for memory/Flows/parallel reads. High-latency parallel
      comparison and fast-local benchmark recorded; 4-page cited comparison passed.
- [x] Phase 6 UX/hardening/docs: handoff/Flow/memory/receipt surfaces, receipt
      telemetry, snapshot provenance, alt-text injection coverage, final 25/25
      security benchmark with 0 failures, final docs and benchmark reports.
- [x] Phase 7 production AI settings: versioned `settings.json` v2 shared by the
      controller and harness; AI settings view with provider readiness, install
      and sign-in commands, setup-guide links, custom binary/Ollama URL, disable
      toggle, custom ACP engine add/remove, per-provider model and reasoning,
      and editable task limits. Harness re-validates/clamps every value; custom
      commands avoid shell interpolation; foreign API keys stay stripped. Tests
      cover defaults, clamping, migration, provider paths, disabled providers,
      custom engines, health policy, MCP ceilings, and the UI limit round trip.
- [x] Phase 8 Project Home redesign + workspace lifecycle reliability: removed
      the duplicate Space rail, sidebar project-switcher popover, filler tool
      grid, and command-center card; Zen owns workspace switching. Added
      Project Pulse (tabs, identity, snapshots, latest-snapshot restore),
      project-scoped AI activity, empty/archived states, and a new-tab Home
      preference. Added archive/restore/relink/recovery for projects whose
      workspace disappears, serialized workspace reconciliation driven by
      post-cache `ZenWorkspacesUIUpdate`, transactional create with rollback,
      transactional delete, separate Clear project data, and live active-
      workspace project derivation without stale ghost projects.
- [x] Phase 9 pane layout convergence: stable AI dock inside
      `#zen-tabbox-wrapper` (no reparenting), pane radius/gap tokens, all four
      corners 20 px on viewport/Home/AI host, real 8 px+ gutter with splitter
      occupying it, explicit closed/docked/overlay state machine with
      `transitionend` and fallback only, single width variable, display-width
      clamping with saved-width restore, reduced motion, and removal of inline
      Home bounds/observers and Zen sidebar mutations. Geo tests and built
      audit: 8 px gutter, equal corners, overlay 8 px insets, exact width
      restore, 205 browser tests.
- [x] Voice browser agent (browser-only): `Agent | Voice` mode switch, settings
      v3 with loopback-validated local Whisper endpoint/language/input/consent/
      HUD position, explicit microphone consent, 16 kHz 20 ms AudioWorklet or
      ScriptProcessor capture, adaptive VAD with early/partial display-only
      transcription, final-only dispatch, barge-in/stop, approval/handoff/blur
      release, one active microphone window registry, root-level draggable HUD
      in `#zen-tabbox-wrapper`, fast policy-checked scroll commands, and
      `/voice/transcribe` plus `/voice/turn` harness routes. Cloud realtime is
      gated/unavailable and no provider keys are stored. Node 38/38, browser
      274 passed, lint 0; see `DEVSPACE_VOICE.md`.
- [x] Settings and task data under `<profile>/devspace/ai/`.
- [x] Stable right-side AI dock that shrinks the browser content viewport with
      a persisted draggable width, equal four-corner panes, and a stable overlay
      card on narrow windows.
- [x] Right-side AI chat surface with a clean chat surface, inline execution
      trace, context strip, history/audit sheets, approvals, and stop.
- [x] Manual validation of real navigation, tool results, approval memory,
      domain allowlists, audit export/clear, history resume, shadow/frame
      snapshots, hover/key, uploads, downloads, and screenshots.
- [x] Manual validation of real Codex, Antigravity, and OpenCode ACP tasks, plus
      the Gemini auth failure path and ACP permission handling.
- [x] Documentation: `DEVSPACE_AI.md`; evidence screenshots
      `devspace-ai-empty.png`, `devspace-ai-task.png`,
      `devspace-ai-working.png`, `devspace-ai-approval.png`,
      `devspace-ai-approved.png`, `devspace-ai-menu.png`,
      `devspace-ai-context.png`, `devspace-ai-light.png`,
      `devspace-ai-history.png`, `devspace-ai-audit.png`,
      `devspace-ai-tablet.png`, `devspace-ai-mobile.png`, and
      `devspace-dashboard-tablet.png`.
- [ ] Bundled/signed harness helper (Node is currently required).
- [ ] JavaScript dialog and native file-picker automation via a scoped BiDi
      fallback.
- [ ] Accessibility, forced-colors, and prompt-injection regression coverage.
