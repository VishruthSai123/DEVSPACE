# DEVSPACE Changelog

## Unreleased — 2026-12-17 — Browser-only realtime voice browser agent

### Added

- `Agent | Voice` browser-agent modes: existing promptable Agent stays intact;
  Voice runs final-transcript speech turns through the same harness, tools,
  policy, approvals, handoff, limits, audit, and receipts.
- Settings v3 with validated local Whisper endpoint, language, push-to-talk or
  hands-free input, explicit microphone consent, HUD position, and reserved
  realtime fields. Loopback-only `POST /voice/transcribe` and policy-checked
  `POST /voice/turn` harness routes.
- Browser capture using AudioWorklet (ScriptProcessor fallback), 16 kHz mono
  PCM16 20 ms blocks, adaptive VAD with early/partial display-only transcription,
  final-only dispatch, barge-in/stop, and one active microphone window.
- Deterministic fast scroll commands through `browser_scroll` with no model
  turn or screenshot; denied sites still block and the normal audit/receipt path
  is used.
- Root-level floating Zen voice HUD in `#zen-tabbox-wrapper`: idle orb,
  listening/working/error capsule, `Needs you` approval/handoff state, clamped
  draggable position, live audio-level bars, Stop/Open controls, and reduced
  motion support.
- Voice settings section with copyable local Whisper setup command and honest
  configured/unavailable status. Cloud realtime transports are explicitly
  disabled.

### Verified

- `npm run test:devspace` 38/38 passed.
- Browser mochitest 274 passed, 0 failed, 6 todo.
- Lint 0 errors/warnings, typecheck and token check passed.
- No raw audio is persisted; approvals are not granted by ordinary voice input;
  microphone capture requires explicit consent and releases on stop, blur,
  handoff, approval, mode switch, or unload.

## Unreleased — 2026-12-16 — Project Home and workspace lifecycle reliability

### Added

- Stable docked/overlay AI pane layout with equal 20 px four-corner radii on
  viewport, Project Home, and AI host; an 8 px+ gutter; a gutter-only splitter;
  a stable parent in `#zen-tabbox-wrapper`; no DOM reparenting; display-width
  clamping with saved-width restore; and reduced-motion support.
- Project Home single surface for the active workspace with resources, recently
  opened, Workspace pulse (tabs, identity, snapshots), latest snapshot restore,
  and project-scoped AI activity.
- Archived project recovery: projects whose Zen workspace is deleted with user
  data are archived and hidden from active surfaces; Archived projects supports
  Restore into a new workspace, Relink to an unclaimed workspace, and permanent
  Delete.
- New-tab preference `showHomeOnNewTab` (default on) so users can keep native new
  tabs while still opening Home from the DEVSPACE launcher.
- Separate Clear project data and Delete workspace actions.

### Fixed

- The AI pane no longer appears attached to the viewport: a real gutter separates
  independently rounded panes, and the splitter has no negative margins.
- Opening/closing/resizing AI no longer reparents the panel, runs ResizeObserver
  width saves during transitions, writes per-frame inline Home bounds, or
  mutates Zen sidebar expand/empty-tab state.
- Deleting a Zen workspace no longer leaves a ghost project on Project Home or
  in active project lists; empty projects are purged and data-bearing projects
  are archived.
- Workspace reconciliation now serializes native workspace events and waits for
  Zen's post-cache `ZenWorkspacesUIUpdate`, eliminating stale-cache sync races.
- The active project is derived only from the live active workspace; a stale
  `activeProjectId` can no longer resurrect a removed workspace project.
- Project creation is transactional: workspace creation is verified before
  metadata commit and rolled back if metadata fails.
- Project deletion is serialized; a failed workspace removal does not delete
  project metadata.

### Removed

- Duplicate 72 px Spaces rail, Zen sidebar project-switcher popover, filler
  project-tools card grid, command-center card, and outdated relink copy.

## Unreleased — 2026-12-15 — Production agent workflows and AI settings

### Added

- Policy-checked `browser_act` batch DSL with assertions, idempotency, structured
  failures, semantic locator fallback, and failure screenshots.
- Human Take over / Hand back handoff for sensitive fields, checkpoints, and
  proof receipts with verified/unverified status.
- Versioned local Flows with a zero-model runner, deterministic self-heal, and
  side-effect approvals.
- Project-scoped local memory, parallel cited reads, and read-only inbound MCP
  tools for memory and Flows.
- Versioned AI settings v2 with provider install/sign-in setup, custom binary or
  Ollama URL, provider disable, custom ACP engines, per-provider model and
  reasoning, and editable task limits replacing hardcoded 80 tool calls and 15
  minutes.
- AI settings view with provider readiness, setup-guide links, Copy buttons,
  Restore defaults, and current task usage.

### Changed

- Task limits now default to 80 tool calls / 15 minutes / 40 model turns / 40
  batch steps / 4 parallel URLs / 3 workers, with hard ceilings and local
  persistence.
- Provider API keys remain outside DEVSPACE; built-in providers use their own
  CLI login. Custom commands are split into executable + args without a shell.
- Browser mochitest count is 205 passed, 0 failed, 5 todo; unit tests are 31/31.

## Unreleased — 2026-12-14 — Agent control and privacy

### Added

- Graphics-surface discovery for canvas, large SVG, embed, and object regions.
- Coordinate browser click, hover, and drag for canvas/WebGL/game/chart pages.
- Visible agent cursor/target overlay and a `Take over` stop-and-focus control.
- Per-site `Allow`/`Deny` policies with session or persistent scope.
- Native file-picker uploads after approval; 5 MB read limit and clean cancel.
- Screenshot redaction for detected password, payment, and sensitive fields.
- Unit/browser coverage and evidence for coordinate input, takeover, site policy,
  native picker open/cancel, and viewport/full-page screenshot redaction.

### Fixed

- Resource Open and Recently opened actions now create and select their tab,
  dismiss the dashboard synchronously, and never leave the dashboard covering a
  loading or unreachable resource tab stuck on `about:blank`.
- Switching to or opening an unlinked project creates and links a native
  workspace automatically instead of showing a dead-end error.
- Dashboard hover states use one neutral subtle surface token and explicit text
  colors; the resource Open button no longer turns light-on-grey when hovered.
- Active project state stays synchronized with the current Zen workspace after
  initialization.

### Changed

- Agent uploads no longer accept a local path as the file source.
- Sensitive approvals no longer offer action or site memory shortcuts.
- Tab ownership and overlay cleanup now clear before task/tab ownership is
  released.
- Saved-resource opens honor the target origin's deny policy.
- Browser mochitest count is 205 passed, 0 failed, 5 todo; unit tests are 31/31.

## Unreleased — 2026-12-09 — DEVSPACE foundation

### Added

- DEVSPACE product configuration, icons and brand asset generator.
- Project model mapped to native Zen workspaces.
- Project dashboard on the blank/new-tab surface.
- Sidebar project switcher.
- Identity manager built on Firefox containers.
- Project resource manager with categories, pinning, ordering, identity-aware
  launch and secure URL validation.
- DEVSPACE actions and project-resource search in Zen's existing command palette.
- Project session snapshots with secret stripping.
- Tab manager with project filtering, duplicate detection, identity badges,
  parking and native unload.
- Bulk inactive-tab actions.
- Redirect-loop warning.
- Preferences for restore/snapshot/unload behavior.
- Schema-versioned local metadata store with backup/corruption recovery.
- Engine-independent unit tests and a browser mochitest.
- Architecture, security, licensing, upstream and release documentation.

### Changed

- Upstream source synchronized to `ecfa19fa`.
- Product source repository and binary identity changed to DEVSPACE.
- Branding assets replaced in release and twilight directories.
- Automatic browser updates disabled until a signed DEVSPACE host exists.
- Zen donation/marketplace UI entry points removed.
- URL-bar contextual identity indicator enabled.
- Installer, startup, release-note and manual-update URLs now point at the
  DEVSPACE fork; upstream Zen share uploads are disabled in this build.
- DEVSPACE surfaces rebuilt on Zen's own design tokens, `message-box` type
  scale, radii, shadows, and icon set.
- Dashboard, project switcher, project dialog, resource cards, tab manager,
  identity manager, snapshots, and toasts use the compact Zen chrome style.
- Project tiles now use clean colored initials/custom glyphs instead of an
  emoji-style icon form field.
- Resource, tool, and action buttons use real Zen icons with consistent hover
  and focus states.
- Removed hard card outlines and excess copy; resource actions reveal on
  hover/focus and the dashboard now has 1200/980/680 px responsive breakpoints.
- Localization brand strings replaced with a repeatable script.
- Dependency overrides for patched cross-spawn, follow-redirects, sharp and yaml.
- Surfer Windows lookup patched post-install.

### Fixed

- Duplicate-tab detection now keeps tabs from different containers/identities
  separate even when the URL matches.
- Dialog action buttons disable while running and re-enable on failure instead
  of allowing duplicate submissions.
- Dashboard and overlay templates now mount correctly in XHTML browser chrome;
  the dashboard keeps its expected element id and all static buttons.
- Refreshed the en-US locale packs; restored the URL bar `Search...`
  placeholder and other missing Zen/Firefox strings.
- Added accessible labels to project color choices and the tab-manager project
  filter, and removed the stray badge separator.

### Verified

- Local Windows x86_64 verification build completed and produced
  `dist/bin/devspace.exe` plus `xul.dll`.
- `zen/tests/devspace` browser mochitest: 17/17 subtests, 0 failures.
- Built-browser acceptance: project, resource, container identity, snapshot,
  tab manager, preferences, and restart persistence.
- Evidence and local build overrides: `DEVSPACE_BUILD_VERIFICATION.md`.

### Known limitations

- Signed installer, Authenticode, MAR/update host, and release LTO build are not
  configured or verified.
- Full upstream test suite and remaining manual acceptance scenarios pending.
- Professional localization review pending.
- Update video asset clearance/replacement pending.
