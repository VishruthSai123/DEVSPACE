# DEVSPACE Local Build Verification

Date: 2026-12-12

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
| Unit tests | `npm run test:devspace` - 21/21 passed |
| Typecheck | `npm run typecheck` — passed |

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

## Browser tests

```text
mach mochitest --headless zen/tests/devspace
Passed: 40
Failed: 0
Todo: 0
Ran 41 checks (40 subtests, 1 tests) — OK
```

The test covers browser-chrome dashboard mounting, project/workspace mapping,
resource creation, snapshot sanitization, and missing-container repair.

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

Dashboard screenshot: `docs/devspace/assets/devspace-dashboard.png`.

The DEVSPACE surfaces were subsequently rebuilt on Zen's tokens and icon set;
the light and dark dashboard, project dialog, project switcher, tab manager, and
identity manager were inspected in the built browser. The UI mapping is recorded
in `DEVSPACE_UI_SYSTEM.md`, and the browser mochitest remains 28/28 after the
revamp.

The project page was then rebuilt to the approved reference layout. Live chrome
measurements at 1440×900 recorded a 256 px sidebar, 78 px top bar, 48 px content
padding, 24 px grid gap, 304 px recent panel, 164 px resource card, four equal
tool columns with 12 px gaps, and 126 px tool cards. The project title is 28 px,
section headings are 18 px, and body text is 13 px. Cards, dialogs, panels, and
rows use 40 px corners; buttons, inputs, and badges are pills; square tiles and
card controls use a 40% radius.

The dark palette is exactly `#0c1015` page, `#11171d` sidebar, `#171f27` cards,
and `#2a3540` 1 px borders. Primary actions use the reference's light neutral
`#d9dfe4` with `#0c1015` ink, and brand/project/resource/recent tiles are
neutral with 40% radii. The 40% rounding pass also covers cards, rows, buttons,
fields, badges, the project switcher, dialogs, confirmations, and toasts; dots
and color swatches remain circular. The light presentation keeps the same
structure.

A sidebar-overlap bug was reproduced at 980 px with the Zen sidebar expanded:
the tabbox stayed full-width under the sidebar, so the dashboard’s project rail
was hidden and the project page was clipped. The dashboard now measures the
tabbox and navigator-toolbox geometry, offsets itself to the right of an
overlaying sidebar, and uses container queries on its actual width. The project
rail collapses to 72 px and the page reflows without clipping or horizontal
scrolling; collapsing the sidebar expands the dashboard automatically.

The original close path was also broken because the dashboard lives on an empty
tab, which kept `zen-has-empty-tab` on the navigator toolbox and forced the Zen
sidebar open. Activating compact mode on the dashboard now clears that guard and
collapses an expanded sidebar, so the existing compact-mode toggle slides the
sidebar fully to the left. Evidence:
`docs/devspace/assets/devspace-dashboard-sidebar-open.png`.

At
900 px and 680 px window widths
the sidebar collapses to a 72 px icon rail, the recent panel stacks below
resources at 304 px, tool cards wrap to two then one column, and the resource
card stacks its actions. Dashboard and content scroll widths matched their
client widths at both sizes, so there is no horizontal scrolling or clipping.

The resource overflow dialog was opened to confirm Open with another identity,
Move up, Move down, Edit, and Remove remained functional. Evidence:
`docs/devspace/assets/devspace-dashboard.png` (dark 1440),
`devspace-dashboard-light.png` (light 1440), `devspace-dashboard-900.png`, and
`devspace-dashboard-680.png`.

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

- The panel mounted closed, opened from the dashboard top bar and Zen sidebar,
  and `Ctrl+Shift+A` toggled it.
- The panel measured 380 px wide at 1440 px and stayed inside the visible
  content area. When the dashboard was visible it started below the 78 px top
  bar; on a live page it overlaid the page from the content top.
- The local harness started from the browser, reported `Local harness running`,
  and exposed Claude Code, OpenAI Codex, Google Antigravity, Google Gemini,
  GitHub Copilot, Cursor Agent, Qwen Code, OpenCode, custom ACP, and a local
  tool-calling model through `/health`.
- The AI panel was revamped to a compact chat surface: right-aligned user
  bubbles, an inline collapsible execution trace, plain assistant text, a
  header menu, and a composer with provider/model/approval dropdowns.
- The active trace step used a thin rotating ring and shimmer; completed steps
  switched to static checkmarks. The live timer was observed at
  `Working · 2s` and `Working · 4s`; skeleton placeholders were visible until
  response text arrived.
- The waiting-for-approval state showed `Waiting for approval`, an active step,
  skeleton placeholders, an `Approval needed` status pill, and the approval card.
- The header menu opened and closed with Escape; the context strip opened the
  Context sheet; the back button restored chat.
- The light color scheme was inspected with computed colors
  (`#0f1720` text on `#ffffff`) and captured in `devspace-ai-light.png`.
- A local tool-calling loop executed a real `browser_snapshot` through the
  Firefox actor and rendered the tool result and completion in the panel.
- A snapshot of a fixture page included a button inside an open shadow root
  (`shadow: true`) and a button inside a same-origin iframe (`frame` URL), and
  actions on those refs succeeded.
- Hover changed real page state (`not hovered` to `hovered`), keyboard input was
  delivered to a focused element, and viewport, full-page, and element
  screenshots completed.
- A local file was uploaded into a real `<input type="file">`; a later snapshot
  listed `upload-test.txt` in the input's files.
- `browser_download` wrote a fixture file to the system Downloads folder and
  `browser_downloads` listed the completed download.
- A local `browser_navigate` action produced an approval card. `Allow once`
  executed the navigation to `https://example.com/`; the dashboard hid, the
  live page appeared behind the panel, and the task completed.
- `Always this task` remembered `browser_navigate`; a second navigation in the
  same task ran as `remembered_task` without a card.
- `Always this site` stored `https://example.com` in settings; the next task
  navigated without a card and the audit recorded `remembered_domain`.
- The Context tab added and removed `https://example.org`; the Audit tab
  exported a 7 KB NDJSON file to Downloads and cleared the visible records.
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
- Audit, history, and settings were written under `<profile>/devspace/ai/`.

Evidence:

- `docs/devspace/assets/devspace-ai-empty.png`
- `docs/devspace/assets/devspace-ai-task.png`
- `docs/devspace/assets/devspace-ai-working.png`
- `docs/devspace/assets/devspace-ai-approval.png`
- `docs/devspace/assets/devspace-ai-approved.png`
- `docs/devspace/assets/devspace-ai-menu.png`
- `docs/devspace/assets/devspace-ai-context.png`
- `docs/devspace/assets/devspace-ai-light.png`
- `docs/devspace/assets/devspace-ai-providers.png`
- `docs/devspace/assets/devspace-ai-history.png`
- `docs/devspace/assets/devspace-ai-audit.png`

Earlier provider-validation screenshots (`devspace-ai-codex.png`,
`devspace-ai-antigravity.png`) remain in the assets folder for reference; they
predate the latest panel layout revamp.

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
