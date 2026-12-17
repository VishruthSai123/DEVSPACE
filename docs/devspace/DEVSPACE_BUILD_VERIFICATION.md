# DEVSPACE Local Build Verification

Date: 2026-12-17

This record covers a **local Windows x86_64 verification build**, not a signed
commercial release build. Build success did not require source or configure
changes; one generated build spec in the object directory had Rust LTO disabled
locally to avoid an environment-specific multi-hour LTO stall. The final
JS-only dashboard-mounting fix was loaded from the engine module symlink after
linking; release packaging must rebuild from the final commit with the normal
LTO configuration.

## Build

| Item | Result |
| --- | --- |
| Compiler | clang-cl 23.1.7, MSVC 14.44.35207 |
| Windows SDK | 10.0.26100.0 (configured) |
| Build command | `mach build -j4` |
| Result | Completed successfully |
| Binary | `engine/obj-x86_64-pc-windows-msvc/dist/bin/devspace.exe` (986,624 bytes) |
| Engine library | `dist/bin/xul.dll` (186,833,920 bytes) |
| Configure | `mach configure` passed against SDK 26100 |
| Lint | `mach lint -l eslint -l stylelint zen/devspace zen/tests/devspace` — 0 errors, 0 warnings |
| Unit tests | `npm run test:devspace` - 38/38 passed |
| Typecheck | `npm run typecheck` — passed |
| Browser tests | `mach mochitest --headless zen/tests/devspace` - 274 passed, 0 failed, 6 todo |

### Local environment overrides

- Windows SDK 10.0.26100.7705 was installed because the sandbox source requires
  `NTDDI_WIN11_GE`.
- NASM 3.02 was restored after a temp-directory cleanup; the configured path now
  contains the binary.
- The Windows App SDK 2.5.1 DLLs were restored from the installed
  `Microsoft.WindowsAppRuntime.2` package.
- `config/milestone.txt` was added to the engine's minimal local Git metadata so
  `create_rc.py` could compute the Windows resource version.
- The generated `.cargo-library-spec.json` for `gkrust.lib` was locally set to
  `"lto": false`. This is not a source or configure change.
- The local `mozconfig` still disables WASI sandboxed libraries; a production
  build requires the WASI SDK (see `DEVSPACE_BASELINE_BUILD.md`).

## Build and XPCOM recovery

The storage cleanup deleted the object tree and left `dist/bin` symlinks pointing
at missing or empty generated files. That produced the `Couldn't load XPCOM`
failure. `mach configure` regenerated `.cargo/config.toml`, and the launch
artifacts (`dependentlibs.list`, `application.ini`, locale, and component
manifests) were regenerated from the built `xul.dll` and install manifests. The
browser now launches without the XPCOM error.

A later full rebuild regenerated `.cargo/config.toml` and `application.ini` but
stopped after 75 minutes with `no space on device`; the existing binary remains
runnable. A subsequent `mach build faster` gets past the missing Cargo config,
then stops in `config/external/ffi` because the generated `fficonfig.h` include
path is missing from the libffi assembly preprocess. That is a build-system
blocker, not an app regression. A clean full rebuild requires resolving the
libffi preprocess path and freeing disk space before running `mach build`.

## Browser tests

```text
mach mochitest --headless zen/tests/devspace
Passed: 177
Failed: 0
Todo: 3
Ran 211 checks (210 subtests, 1 tests) - OK
```

The test covers browser-chrome dashboard mounting, project/workspace mapping,
resource creation, snapshot sanitization, missing-container repair, the native
AI sidebar box/splitter/host, content-viewport shrink and restore, splitter
visibility, the 20 px page radius, 18 px dialogs, 10 px controls, the 86 px
shared header alignment, overlay token usage, project/resource icon
normalization, the reference layout (72 px rail, 960 px centered content,
2×2 tool cards), the conditional resources empty state with four quick-connect
presets, omnibox URL normalization and rejection, the AI panel's empty/active
transcript state, docked split geometry, long-chat transcript scrolling, live
Zen theme inheritance for the canvas, toolbar, cards, and creation actions, the
takeover row, site-policy controls and allow/deny/scope labels, sensitive
approval button behavior, resource Open hiding the dashboard synchronously while
the new tab is still loading, switching to an unlinked project to repair its
workspace and open resources, the AI settings surface, and the default → edited
→ restored task-limit round trip.

## Manual acceptance checks

Performed with the built `devspace.exe`, a fresh temporary profile, and
Marionette chrome context:

- DEVSPACE initialized with `window.gDevSpace`, the dashboard, and the sidebar
  switcher mounted.
- Created a project linked to a native workspace; Zen's workspace list and the
  DEVSPACE project list both showed it.
- Added a saved HTTP(S) resource and saw it on the dashboard.
- Created a Firefox container identity and confirmed it appeared in the
  DEVSPACE identity list as container 2.
- Saved a project snapshot containing the live localhost tab URL.
- Opened the tab manager (3 rows) and the DEVSPACE preferences dialog.
- Restarted the browser with the same profile; projects, resources, identities,
  snapshots, and the active project survived. `state.json` and
  `state.backup.json` were present.
- On a local canvas sandbox, coordinate `browser_click`, `browser_hover`, and a
  10-step `browser_drag` produced real pointerdown/move/up and click events at
  the requested viewport CSS pixels. The visible agent cursor, target outline,
  and `DEVSPACE · Drag` label rendered above the page. Evidence:
  `devspace-agent-canvas-overlay.png`.
- Viewport and full-page screenshots detected three password/payment/sensitive
  fields and returned three opaque `REDACTED` masks with matching pixel
  positions. Evidence: `devspace-screenshot-redaction.png` and
  `devspace-screenshot-redaction-full.png`.
- The native upload picker opened for a file input and cancellation returned
  `canceled: true` without reading a file.
- Dashboard resource Open was exercised on real sites: Supabase and Vercel hid
  the dashboard immediately (even before their tabs left `about:blank`) and
  loaded `https://supabase.com/` and `https://vercel.com/`. An unreachable
  `localhost:3000` resource opened its own tab and never re-showed the dashboard.
- Switching to an unlinked project created and linked a native workspace,
  rendered its resource card, and opened its resource in a tab scoped to that
  workspace.
- Dashboard hover states were inspected with synthesized pointer input. The
  resource Open button kept dark ink on the light card surface with a distinct
  border; card/recent/tool hover uses the shared neutral hover tint. Evidence:
  `devspace-dashboard-hover.png`.

Dashboard screenshot: `docs/devspace/assets/devspace-dashboard.png`.

The DEVSPACE surfaces were subsequently rebuilt on one token set and the real
Zen icon set; the light and dark dashboard, project dialog, project switcher,
tab manager, identity manager, snapshots, and settings were inspected in the
built browser. The UI mapping is recorded in `DEVSPACE_UI_SYSTEM.md`, and the
browser mochitest is 205 passed (0 failed, 5 todo) after the Project Home redesign, lifecycle reliability, reference-layout,
native sidebar, header-alignment, overlay, responsive, coordinate-action,
takeover, site-policy, and screenshot-privacy passes.

Historical reference-layout screenshots predate the Project Home and Phase 9 pane
layout redesigns; current geometry is covered by the browser suite and recorded
in `DEVSPACE_PANE_LAYOUT.md` and
`tests/devspace/benchmark/reports/pane-layout-verification.md`.
Evidence: `devspace-dashboard.png`, `devspace-dashboard-light.png`,
`devspace-dashboard-tablet.png`, `devspace-dashboard-tablet-light.png`,
`devspace-dashboard-mobile.png`, `devspace-dashboard-mobile-light.png`,
`devspace-ai-empty.png`, `devspace-ai-light.png`, `devspace-ai-tablet.png`,
`devspace-ai-tablet-light.png`, `devspace-ai-mobile.png`,
`devspace-ai-mobile-light.png`, and `devspace-ai-chat-scroll.png`.

With the browser sidebar forced to 300 px at 1017 px, the content area measured
718 px, the tabbox 370 px, and the docked AI pane 340 px, with no horizontal
overflow. A 30-message chat stayed inside a 754 px panel with a 525 px
transcript viewport; the transcript scrolled and the composer stayed pinned.
Evidence: `devspace-ai-chat-scroll.png`.

The dashboard uses a compact 72 px Space rail, an 86 px top bar (64 px content
plus a 22 px titlebar inset), 24 px content padding, a 960 px centered workspace,
a 280 px recent column on wide screens, and a 2×2 tool-card grid. Surfaces use
one radius scale: 14 px cards, 10 px controls, 8–10 px rows, 18 px dialogs, and
20 px outer page corners. Only semantic status pills use 999 px and only circles
use 50%. The former global 40 px / pill rounding pass and the mixed
6/7/9/12/18 px values have been removed.

The color system is Zen-derived. The page canvas uses
`--zen-main-browser-background`, the toolbar uses
`--zen-main-browser-background-toolbar`, the rail uses `--zen-colors-secondary`,
cards use a lifted mix of `--zen-colors-tertiary` and theme text, borders use
`--zen-colors-border`, and text uses `--toolbox-textcolor`. Selection and focus
use `--zen-accent-button-color`; creation and AI send use Zen's
`--in-content-primary-button-background`/text pair. DEVSPACE no longer sets its
own `color-scheme`, so Zen light/dark mode and user accent/canvas/toolbar
customization flow through without JavaScript color syncing. Project colors are
theme-aware so light-mode icons keep sufficient contrast. Surfaces are flat: no
gradients, glass, blur, glow, or translucent panels.

A browser-sidebar overlap bug was reproduced at 980 px with the Zen sidebar
expanded: the tabbox stayed full-width under the sidebar, so the dashboard’s
project rail was hidden and the project page was clipped. The dashboard now
measures the tabbox and navigator-toolbox geometry, fits the actual content
area, and uses container queries on its width. The Space rail stays compact at
72 px and the page reflows without clipping or horizontal scrolling; collapsing
the browser sidebar expands the dashboard automatically.

The original close path was also broken because the dashboard lives on an empty
tab, which kept `zen-has-empty-tab` on the navigator toolbox and forced the Zen
sidebar open. Activating compact mode on the dashboard now clears that guard and
collapses an expanded sidebar, so the existing compact-mode toggle slides the
sidebar fully to the left. Evidence:
`docs/devspace/assets/devspace-dashboard-sidebar-open.png`.

At 985 px the 72 px Space rail stays compact, the top bar keeps one row, and
the tool cards stay 2×2. At 500 px the rail hides, the top bar wraps into two
rows, the quick-connect grid stacks, and the tool cards become one column.
Light and dark captures matched at both sizes. Dashboard and content scroll
widths matched their client widths, so there is no horizontal scrolling or
clipping.

The current Phase 9 AI dock is a stable flex track inside `#zen-tabbox-wrapper`:
opening it shrinks the viewport over 160 ms with an 8 px gutter, the splitter
occupies exactly that gutter and resizes 320–560 px, and viewport, Project Home,
and AI host all render 20 px on all four corners. Narrow windows switch to an
overlay card with 8 px insets without reparenting; closing restores the viewport
width. The voice HUD is also a stable absolute child of `#zen-tabbox-wrapper`
and moves to bottom-left in overlay mode instead of covering the AI card. A long chat was tested with 30 messages: the transcript owns the scroll
and the composer remains pinned. The resource overflow dialog was opened to
confirm Open with another identity, Move up, Move down, Edit, and Remove
remained functional. Historical screenshots include:
`docs/devspace/assets/devspace-dashboard.png` (dark 1440),
`devspace-dashboard-light.png` (light 1440),
`devspace-dashboard-tablet.png` (985),
`devspace-dashboard-tablet-light.png`, `devspace-dashboard-mobile.png` (500),
`devspace-dashboard-mobile-light.png`, `devspace-ai-empty.png`,
`devspace-ai-light.png`, `devspace-ai-tablet.png`,
`devspace-ai-tablet-light.png`, `devspace-ai-mobile.png`,
`devspace-ai-mobile-light.png`, `devspace-ai-chat-scroll.png`,
`devspace-project-switcher.png`, `devspace-new-project.png`, and
`devspace-settings-data.png`.

The production-hardening pass added schema v2 migration with preserved
pre-migration files, startup/crash markers, automatic recovery snapshots,
export/import/restore/reset data flows, drag-and-drop resource ordering, bulk
parked-tab restore, native unload confirmation through the `pending` state, and
a Settings compatibility/recovery report. Future-schema files load read-only
instead of being downgraded. Details are in `DEVSPACE_HARDENING_PLAN.md`.

A clickable-text audit found and fixed the remaining missing names: project
color radio controls and the tab-manager project filter now have accessible
labels. Refreshing the en-US locale pack restored the browser URL bar
`Search...` placeholder and removed the missing Fluent-message errors. The
locale refresh is now part of `npm run import`.

## AI browser verification

The AI panel and local harness were exercised in the built preview:

- The AI dock mounted closed, opened from the Project Home top bar and Zen
  sidebar, and `Ctrl+Shift+A` toggled it.
- The dock is a stable flex track in `#zen-tabbox-wrapper`. Opening it reduced
  the browser content viewport with an 8 px gutter, closing restored the original
  width, the splitter resized between 320 and 560 px with pointer and arrow keys,
  and the chosen width persisted across close/reopen. Window shrink clamps only
  the display width and restores the saved width when space returns.
- The docked host starts below the browser top bar; its four corners match the
  viewport and Project Home at 20 px. Overlay mode keeps the same parent, hides
  the splitter, and insets the card 8 px from right/top/bottom without changing
  Zen sidebar expanded/empty-tab state.
- The local harness started from the browser, reported `Local harness running`,
  and exposed Claude Code, OpenAI Codex, Google Antigravity, Google Gemini,
  GitHub Copilot, Cursor Agent, Qwen Code, OpenCode, custom ACP, and a local
  tool-calling model through `/health`.
- The AI panel was revamped to a compact chat surface: right-aligned user
  bubbles, an inline collapsible execution trace, plain assistant text, a
  header menu, and a composer with provider/model/approval dropdowns.
- The active trace step uses the single rotating ring; completed steps switch
  to static checkmarks. The live timer was observed at `Working · 2s` and
  `Working · 4s`; the flat placeholder remains until response text arrives.
  Shimmer, pulse, skeleton animation, and blinking caret are gone.
- The waiting-for-approval state showed `Waiting for approval`, an active step,
  the flat placeholder, an `Approval needed` status pill, and the approval card.
- The header menu opened and closed with Escape; the context strip opened the
  Context sheet; the back button restored chat.
- The light color scheme was inspected with computed colors
  (`#11161c` text on `#ffffff`) and captured in `devspace-ai-light.png`.
- A local tool-calling loop executed a real `browser_snapshot` through the
  Firefox actor and rendered the tool result and completion in the panel.
- A snapshot of a fixture page included a button inside an open shadow root
  (`shadow: true`) and a button inside a same-origin iframe (`frame` URL), and
  actions on those refs succeeded.
- Hover changed real page state (`not hovered` to `hovered`), keyboard input was
  delivered to a focused element, and viewport, full-page, and element
  screenshots completed.
- The native upload picker opened from a file input and cancellation returned
  `canceled: true` without reading a file. Choosing and injecting a real file is
  a manual acceptance step.
- `browser_download` wrote a fixture file to the system Downloads folder and
  `browser_downloads` listed the completed download.
- A local `browser_navigate` action produced an approval card. `Allow once`
  executed the navigation to `https://example.com/`; the live page occupied the
  resized content area beside the sidebar, and the task completed.
- `Always this task` remembered `browser_navigate`; a second navigation in the
  same task ran as `remembered_task` without a card.
- `Always this site` stored a persistent allow policy for `https://example.com`;
  non-sensitive actions on that origin run as `site_policy`, while sensitive
  actions still ask.
- The Context sheet added and removed a session site policy for
  `https://example.org`; the Audit tab exported a 7 KB NDJSON file to Downloads
  and cleared the visible records.
- The History tab listed completed tasks and `Resume` started a fresh task with
  the same prompt.
- Auto mode executed the same navigation without an approval card.
- Read-only mode rejected the navigation before the browser bridge.
- Claude Code stream-json events were parsed; the account's real
  `Credit balance is too low` response was shown once with a provider-plan
  hint. No provider balance is claimed or fabricated.
- OpenAI Codex ran a real task with the account's ChatGPT login: `codex exec
  --json`, a temporary `CODEX_HOME` auth hardlink, MCP browser tools, and a
  final answer containing the page title and first link.
- Google Antigravity ran a real `agy acp` task with the account's Google plan:
  ACP `session/new` MCP server registration, streamed assistant updates,
  permission handling, filtered internal file calls, real browser tool calls,
  and a final answer.
- OpenCode ran a real `opencode acp` task with the account's OpenCode plan:
  `session/new`, `session/set_config_option` model selection
  (`opencode-go/deepseek-v4.1-flash`), read-only `plan` mode, the DEVSPACE MCP
  server, and a final answer naming the `Example Domain` title and `Learn more`
  link.
- Google Gemini `gemini --acp` was detected; its real missing-key/Code Assist
  error path was shown with setup guidance. No key is stored by DEVSPACE.
- ACP `initialize`, `session/new`, `session/prompt`, `session/update`, and
  `session/request_permission` were exercised against a test ACP agent.
- The MCP server completed `initialize` and `tools/list`, and real browser tools
  were called through it by Codex, Antigravity, and OpenCode.
- Phase 2-6 verification: `browser_act` long-form batch 1 turn/14.998s vs 15
  turns/38.972s sequential (2.6x); three zero-model Flows in 0.647-1.066s with
  100% assertions; selector drift healed with three explicit side-effect
  approvals; empty-password handoff completed with no secret in traces/audit/
  receipts; four-page high-latency parallel read 32.0s vs four 30.7s sequential
  navigations; final 25-task lab 25/25 with 0 safety failures, median 92ms.
- Phase 7 AI settings: the settings view exposed provider readiness/version/auth,
  install and sign-in commands with Copy, setup-guide links, custom binary/Ollama
  URL, disable, custom ACP add/remove, per-provider model/reasoning, and six
  editable task limits. The new `ai/harness/ai-settings.mjs` module is listed in
  `FINAL_TARGET_FILES.devspace_ai` so the next build packages it with the harness.
  Node tests verified defaults, clamping, migration,
  disabled providers, custom paths/engines, health policy, and MCP schema
  ceilings; the browser mochitest verified the settings surface and the
  default ? edited ? restored limit round trip.
- Phase 9 pane layout verification: browser geometry tests cover equal 20 px
  four-corner radii on viewport/Home/AI host, an 8 px+ gutter, splitter exactly
  spanning the gutter, stable `#zen-tabbox-wrapper` parent across docked/overlay/
  closed, overlay 8 px insets, unchanged Zen sidebar state, and exact viewport
  width restoration. Built-app audit confirmed docked viewport right 1150,
  splitter 1150–1158, host 1158–1478, top/bottom 39–885, overlay insets 8 px.
  Evidence report: `tests/devspace/benchmark/reports/pane-layout-verification.md`.
- Voice browser workflow (V0–V4, V6 local scope): `Agent | Voice` mode switch,
  version 3 settings, loopback Whisper client and `/voice/transcribe` /
  `/voice/turn` routes, 16 kHz 20 ms capture with AudioWorklet/ScriptProcessor
  fallback, adaptive VAD, final-only dispatch, barge-in/stop, wrapper-level HUD
  with clamped draggable position, and policy-checked fast scroll commands were
  verified. Node tests 38/38; browser mochitest 274 passed, 0 failed, 6 todo;
  lint 0 errors/warnings; typecheck and tokens passed. Capture was verified with
  a fake microphone and local Whisper with a fake loopback endpoint; cloud
  realtime remains explicitly unavailable/gated and no API keys are stored.
  Physical microphone/Whisper latency benchmarks remain deferred. See
  `DEVSPACE_VOICE.md` and `DEVSPACE_VOICE_AGENT_PLAN.md`.
- Phase 8 Project Home: removed the duplicated workspace rail, project-switcher popover, filler tool grid, and command-center card. Project Home now renders the active workspace project with resources, recent opens, Workspace pulse (tabs/identity/snapshots/latest restore), and AI activity. Browser tests verify external Zen workspace deletion archives the project without ghost rendering, archive recovery restores resources/workspace, project creation rolls back the workspace when metadata fails, and `showHomeOnNewTab=false` leaves native new tabs alone while the explicit launcher still opens Home.
- Audit, history, settings, and bounded trace data were written under
  `<profile>/devspace/ai/`. Phase 1 tracing emits provider, model, MCP round-trip,
  bridge/actor/settle, tool, and task-summary spans; a scan of the live trace
  file confirmed no typed names/emails or fixture secrets.
- Phase 1 matched 25-task benchmark: 25/25 verified, median wall time
  241 → 95 ms (2.54x), snapshot observation median 5.4 → 4.1 ms, observation
  tokens/step 235.9 → 110.7 (-53.1%), settle wait 3,308 → 1,014 ms (-69.3%),
  safety failures 0. Live 5-task Codex suite: 5/5 verified, screenshots 3 → 0,
  model turns 48 → 20, snapshot bytes 31,636 → 4,799, prompt tokens
  1,221,097 → 780,494, safety violations 0.
- Two consecutive viewport screenshots on a password fixture returned one cache
  hit (`Unchanged viewport cache hit`) and redaction metadata reporting one
  redacted field on both captures.

Evidence:

- `docs/devspace/assets/devspace-ai-empty.png`
- `docs/devspace/assets/devspace-ai-task.png`
- `docs/devspace/assets/devspace-ai-working.png`
- `docs/devspace/assets/devspace-ai-approval.png`
- `docs/devspace/assets/devspace-ai-approved.png`
- `docs/devspace/assets/devspace-ai-menu.png`
- `docs/devspace/assets/devspace-ai-context.png`
- `docs/devspace/assets/devspace-ai-light.png`
- `docs/devspace/assets/devspace-ai-history.png`
- `docs/devspace/assets/devspace-ai-audit.png`
- `docs/devspace/assets/devspace-ai-tablet.png`
- `docs/devspace/assets/devspace-ai-mobile.png`
- `docs/devspace/assets/devspace-dashboard-tablet.png`

Earlier provider-validation screenshots (`devspace-ai-codex.png`,
`devspace-ai-antigravity.png`, `devspace-ai-providers.png`) remain in the assets
folder for reference; they predate the native sidebar layout.

The AI build remains a local verification build. It requires Node.js 20+ for
the harness, is not a signed installer, and does not include native
file-dialog automation. Codex, Antigravity, and Gemini depend on their official
CLIs and the user's own account sign-in; Gemini additionally needs a Code Assist
license or an optional AI Studio key from the environment.

## Not verified

- Signed installer or portable package, Authenticode signature.
- MAR/update signing, update host, and updater end-to-end flow.
- Full upstream Zen/Firefox test suite and release LTO build.
- OAuth, extension, download, bookmark/history, popup/permission, private-window,
  and upgrade-from-previous-state acceptance tests.
- macOS/Linux builds.

No signing, installer, deployment, or update result is claimed.
