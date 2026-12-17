# DEVSPACE AI Browser

Updated: 2026-12-17

## Status

DEVSPACE AI is implemented as a local, self-hosted browser agent. It is not a
hosted AI service and does not include DEVSPACE-paid inference.

The browser-only voice workflow is implemented and documented in
`DEVSPACE_VOICE.md`: an `Agent | Voice` mode switch, local Whisper transcription
through a validated loopback endpoint, push-to-talk/hands-free VAD, a
wrapper-level floating HUD, final-only turn dispatch, barge-in/stop, and
policy-checked fast scroll commands. Cloud realtime speech remains gated and
unavailable; no provider API keys are requested or stored.

Phases 1-7 of `DEVSPACE_AGENT_EVOLUTION_PLAN.md` are implemented and measured:
Fast Observation Engine, secure batch actions/assertions, Take over/Hand back with checkpoints
and proof receipts, local Flows with deterministic self-heal, local project memory/parallel
cited reads, the final UX/hardening pass, and the production AI settings/provider surface.
Documented non-gating follow-ups remain. See `DEVSPACE_AI_SETTINGS.md` for the settings,
provider setup, model/reasoning, and task-limit contract.

The working vertical slice covers:

- A native right-side AI dock with a clean chat surface, inline execution
  trace, context strip, history/audit sheets, approvals, and stop. It is a flex
  sibling of the browser content area, so opening it shrinks the webpage instead
  of covering it.
- A compact interactive DOM index with stable refs, mutation-delta snapshots,
  sectioned text, explicit canvas/cross-origin limits, and an event-driven
  settle engine with `browser_wait_for`.
- Smart vision: DOM-first observation, screenshots on demand (including canvas
  surfaces and click hit-test mismatches), per-task viewport screenshot caching,
  and sensitive-field redaction metadata.
- A compact composer with provider, model, and approval-mode dropdowns. The
  AI settings view adds provider install/sign-in setup, custom binary/URL
  overrides, custom ACP engines, model + reasoning preferences, and editable
  task limits.
- Ongoing-work UI: collapsible execution trace, one rotating active indicator,
  live elapsed time, token streaming, and flat placeholders. No shimmer, pulse,
  skeleton animation, or blinking caret.
- A local harness process managed by DEVSPACE.
- A Firefox-native browser bridge for snapshots (including open shadow DOM and
  same-origin frames), clicks, typing, selection, scrolling, hover, drag,
  keyboard input, navigation, tabs, viewport/full-page/element screenshots,
  uploads, downloads, project/resource access, and snapshots.
- Coordinate-aware input for canvas, WebGL, SVG, image maps, games, and charts:
  click, hover, and drag can target viewport CSS pixels when no DOM ref exists.
- A visible agent cursor and target outline on the live page, plus a clear
  `Take over` action that stops the agent and returns keyboard focus to the page.
- Live-origin approval memory for the current task and site policies (allow or
  deny, session or persistent), scoped Auto mode, and an audit viewer with export
  and clear. History can be resumed or cleared.
- Privacy-aware screenshots that paint opaque `REDACTED` masks over detected
  password, payment, and `data-sensitive` fields before returning the image.
- Native file-picker uploads: the agent can target a file input, but the user
  chooses the actual local file in the browser's own picker.
- Claude Code through the user's existing CLI login.
- OpenAI Codex through the user's ChatGPT plan and `codex login`.
- Google Antigravity through the user's Google account and `agy acp`.
- Google Gemini through Gemini Code Assist or an optional AI Studio
  `GEMINI_API_KEY` already present in the user's environment.
- GitHub Copilot, Cursor Agent, Qwen Code, and OpenCode presets through their
  official ACP servers.
- Any additional ACP agent configured in `acp-engines.json`.
- Local tool-calling models through Ollama.
- Per-provider model selection, unified step/time limits, task history, and
  resume.
- Approval-gated actions, read-only mode, auto mode, audit logging, and
  provider-error reporting.
- A stdio MCP server for external MCP-capable agents.

The default engines use official local CLIs and existing logins. The optional
Google Gemini provider can read `GEMINI_API_KEY` from the user's environment for
AI Studio; DEVSPACE never stores it, never asks for it in the UI, and never
reads provider cookies. No DEVSPACE AI account or paid inference is included.

## Architecture

```text
DEVSPACE chrome
  #devspace-ai-box + #devspace-ai-splitter   native right sidebar
    DevSpaceAIPanel           conversation, trace, approvals, composer
  DevSpaceAIController        open/close, width, responsive mode, context
    DevSpaceAIBridge          Firefox-native browser tools
    DevSpaceAIHarness         local Node helper lifecycle
        local HTTP + SSE      loopback, per-launch bearer token
        stdio JSON bridge     browser requests and responses
        Claude Code CLI       existing login/subscription
        Codex CLI             existing ChatGPT plan
        Antigravity CLI       ACP over stdio, Google account
        Gemini CLI            ACP over stdio, Code Assist/AI Studio
        Custom ACP agent      configured command, ACP over stdio
        Ollama                local tool-calling model
        MCP stdio server      browser tools for every engine
```

The sidebar is mounted as a flex sibling of `#zen-appcontent-wrapper` inside the
browser's top-level flex row. The native layout reduces the webpage viewport when
it opens and restores it when it closes. The dashboard is inside the same content
area, so it reflows automatically; no dashboard-specific padding or overlay
workaround is used.

### Why not Browser Harness or Browser Use directly?

`browser-use/browser-harness` and `browser-use/browser-use` are Chromium/CDP
tools. DEVSPACE is Firefox/Zen. Playwright's Firefox support uses its own
Juggler protocol and patched browser build; it cannot attach to an existing
Firefox/DEVSPACE instance through CDP.

The DEVSPACE implementation uses the browser itself:

- `gBrowser` and `browsingContext` for tabs and navigation.
- A registered `JSWindowActor` for page snapshots and DOM actions.
- `WindowGlobalParent.drawSnapshot` for screenshots.
- The DEVSPACE store for projects, resources, identities, and snapshots.

Browser Harness and OpenMausBot were used as architectural references only. No
source code from either project is vendored. See the licensing notes below.

## Using the panel

- Open with the `AI` button in the Project Home top bar, the sparkles button in the
  Zen sidebar, or `Ctrl+Shift+A`.
- The assistant docks as a stable right-hand pane in `#zen-tabbox-wrapper`.
  Opening it shrinks the viewport with an 8 px+ gutter and closes with one
  track transition; closing restores the viewport exactly.
- The docked sidebar starts below the browser top bar, so the window controls
  remain above it. The Project Home top bar and AI header share the same 86 px
  total height and 22 px inset. The AI host has 20 px all four corners matching
  the viewport, with its own border and gutter. Below 480 px remaining viewport
  width it becomes a stable overlay card inset 8 px from the content edges.
  Opening and closing animate width/gutter and opacity over 160 ms.
- The AI panel has no separate color theme. It uses the same live Zen canvas,
  toolbar, card, border, and text variables as the dashboard, and its action
  buttons use the user's Zen accent, so light/dark mode and theme mods apply
  to both surfaces together.
- The docked panel is height-constrained by the browser content area. The
  transcript owns the scroll, the composer stays pinned at the bottom, and a
  long agent run cannot grow the tab or push the composer off-screen.
- On desktop, drag the splitter in the gutter to resize the sidebar between 320
  and 560 px. Pointer movement is coalesced into one animation frame, transitions
  are disabled while dragging, and the final width is persisted after drag end.
  Window resizing clamps the display width without losing the saved preference.
  The splitter is keyboard-resizable with Left/Right and Home/End; the 480 px
  viewport floor defines docked versus overlay. See `DEVSPACE_PANE_LAYOUT.md`.
- Project Home is one project-focused surface for the active Zen workspace. Zen's
  sidebar owns workspace switching; DEVSPACE does not show a second spaces rail
  or project switcher. Project pulses show tabs, identity, snapshots, latest
  snapshot restore, and project-scoped AI receipts/Flows when the local harness
  is running.
- Choose an engine and optionally a model in the composer. The model field
  accepts aliases (`sonnet`, `haiku`), provider model IDs, or an ACP model ID;
  leave it on `Auto` to use the provider default. **AI settings** is the full
  setup/preferences surface: provider install/sign-in commands, custom binary or
  Ollama URL, disable/re-enable, custom ACP engines, model + reasoning, and
  task limits. Provider auth is completed in the provider's own CLI; DEVSPACE
  does not ask for or store API keys for built-in engines.
- Ask a question or describe a task. The composer keeps the real provider,
  model, and approval controls in compact dropdowns; below 380 px the controls
  tighten and hide the provider dot so all three remain available without
  clipping. The model control displays `Auto` when unset. Secondary views live
  in the header menu.
- The agent sees only the current tab unless it switches tabs with approval.
- Read-only actions run automatically. Navigation, clicks, typing, tab changes,
  resource opens, uploads, downloads, and snapshots follow the selected approval
  mode:
  - `Ask` (default)
  - `Auto (site)` — auto-approve on the starting site and allowed sites; a new
    origin asks, and sensitive actions always ask
  - `Read-only`
- Approval cards show the live origin, target URL, element, and a `Sensitive`
  badge. They offer `Allow once`, `Always this action`, `Always this site`, and
  `Deny`. `Always this action` scopes to the tool and origin for the task;
  `Always this site` stores a persistent allow policy for the origin. Sensitive
  actions show only `Allow once`/`Choose file…` and `Deny`.
- While the agent is working or waiting for approval, a `Take over` control is
  shown above the composer. It stops the agent, removes the page cursor/target
  overlay, focuses the page for manual use (login, CAPTCHA, or correction), and
  keeps the transcript. The `Stop` button remains available for a plain stop.
- Clicking, hovering, or dragging on a canvas/game/chart page shows the
  `DEVSPACE · action` cursor and target outline on the page. The overlay is not
  page content and cannot intercept clicks.
- The header menu opens `Plan & activity`, `Context & sites`, `AI settings`,
  `History`, and `Audit log` sheets. Each sheet has a back button; `Escape` also
  returns to chat. The context strip under the header opens the Context sheet
  directly.
- The `Context` sheet edits site policies, refreshes the page context, checks
  engines, and opens the data folder. The policy form selects `Allow` or `Deny`,
  and `Always` or `This session`, then adds or removes the normalized origin.
- The `AI settings` sheet shows provider readiness, version, resolved binary,
  auth method, install/sign-in commands with Copy buttons, a setup-guide link,
  and a custom-binary/URL override. It can disable a provider, add or remove a
  custom ACP engine, choose a model and reasoning level, and edit the six task
  limits. `Restore defaults` returns the production defaults; `Save limits`
  applies them to new tasks.
- The `History` sheet lists recent tasks with engine, time, status, and a
  `Resume` action that starts a fresh task with the same prompt. It can clear
  the local history.
- The `Audit` sheet shows recent browser actions and decisions, with `Export`
  (NDJSON to Downloads) and `Clear`.
- Closing the sidebar stops an active task, restores focus to the page or the
  opener, and returns the content viewport to its previous width.

## Ongoing-work UI

The chat surface follows the same patterns as a compact agent side panel. The
welcome block is vertically centered while the transcript is empty, and the
quick-start actions are bordered cards rather than flat rows.

- The user prompt is a right-aligned surface bubble. Assistant responses are
  plain text, not nested cards.
- Tool calls and plan steps are grouped into one collapsible execution trace
  per turn. The header reads `Working · 12s` while active and `Worked for 24s`
  when finished; `Waiting for approval` and `Stopped after 12s` are used for
  those states.
- Only the current step uses motion: one thin rotating ring. Labels, dots, and
  placeholders are static. Completed steps switch to a static checkmark; failed
  or denied steps use a static error icon.
- A ticking timer updates the active trace header every second.
- Assistant text streams word-by-word. A flat placeholder is shown while the
  agent is working and no response text has arrived yet. There is no shimmer,
  pulse, skeleton animation, or blinking caret.
- The rotating ring is the only spinner. It is disabled when the user requests
  reduced motion, and all AI transitions are disabled in that mode.

## Engines

### Claude Code

- Detected from the existing `claude` CLI installation.
- Uses the existing Claude Code login (`claude auth status`).
- Runs headless with `--output-format stream-json`, a strict MCP config, an
  explicit MCP tool allowlist, and an explicit `--effort` level (default
  `medium`; override with `DEVSPACE_CLAUDE_EFFORT` = `low`, `medium`, `high`,
  `xhigh`, or `max`).
- API-key environment variables are stripped before the CLI starts.
- Provider errors are shown verbatim with a billing/plan hint. DEVSPACE does not
  claim access to a provider balance it cannot see.

### Local model

- Detected from `127.0.0.1:11434` (Ollama).
- Uses a local tool-calling loop with snapshots, wait conditions, navigation,
  hover, keyboard input, screenshots, uploads, downloads, and page information.
- Requests use an explicit temperature (default `0.1`; override with
  `DEVSPACE_LOCAL_TEMPERATURE`).
- No network calls leave the computer.
- Tool-calling quality depends on the installed model.

### OpenAI Codex

- Detected from the local `codex` CLI.
- Uses the existing ChatGPT plan login (`codex login status`).
- Runs `codex exec --json` with a temporary `CODEX_HOME` containing a hardlink
  to the official CLI's `auth.json`. DEVSPACE does not read or copy the auth
  file; Codex reads it as the official CLI.
- A generated `config.toml` adds the DEVSPACE MCP server with
  `default_tools_approval_mode = "approve"` and an explicit
  `model_reasoning_effort` (default `medium`; override with
  `DEVSPACE_CODEX_EFFORT` = `low`, `medium`, `high`, or `xhigh`). Browser actions
  still go through the DEVSPACE approval broker.
- Runs with `--sandbox read-only`, `--ephemeral`, and `--skip-git-repo-check`.
- Parses `mcp_tool_call`, `command_execution`, `agent_message`, and
  `turn.completed` JSONL events.

### Google Antigravity

- Detected from the official Antigravity CLI (`agy`).
- Uses `agy acp`, the Agent Client Protocol stdio server.
- Uses the Google account and Antigravity plan already cached by `agy`.
- Passes the DEVSPACE MCP server in ACP `session/new` `mcpServers`.
- Streams `agent_message_chunk` updates and handles
  `session/request_permission`.
- MCP tool permissions are auto-approved at the ACP layer; the actual browser
  action approval remains enforced by the DEVSPACE harness.
- Antigravity's internal MCP cache file reads are filtered out of the visible
  transcript.
- Personal Google AI Pro/Ultra accounts should use Antigravity rather than
  Gemini CLI.

### Google Gemini

- Detected from the official Gemini CLI (`gemini`).
- Uses `gemini --acp` with the same ACP client.
- Works with a Gemini Code Assist license, or with an AI Studio
  `GEMINI_API_KEY` already present in the environment. The key is passed only to
  the Gemini CLI process and is never stored by DEVSPACE.
- Personal Google AI Pro/Ultra accounts should use Antigravity; Gemini CLI is
  for Code Assist licenses and paid/optional API-key access in 2026.
- The provider shows “Sign in” until a key or Code Assist environment is
  configured.

### GitHub Copilot

- Detected from the official Copilot CLI (`copilot`).
- Runs `copilot --acp --stdio` with the user's GitHub Copilot subscription.
- Sign in with the Copilot CLI before starting a task.
- Uses the same ACP client and DEVSPACE MCP browser tools as Antigravity.

### Cursor Agent

- Detected from the official Cursor CLI (`cursor-agent`).
- Runs `cursor-agent acp` with the user's Cursor account.
- Sign in with `cursor-agent login`.
- Uses the same ACP client and DEVSPACE MCP browser tools.

### Qwen Code

- Detected from the official Qwen Code CLI (`qwen`).
- Runs `qwen --acp` with Qwen OAuth or an OpenAI-compatible API key already in
  the environment.
- Uses the same ACP client and DEVSPACE MCP browser tools.

### OpenCode

- Detected from the official OpenCode CLI (`opencode`).
- Runs `opencode acp` with the providers configured through
  `opencode auth login`.
- Uses `session/set_config_option` to switch the ACP model. Enter an OpenCode
  model ID such as `opencode-go/deepseek-v4.1-flash` in the model field.
- Requests the read-only `plan` session mode so the external agent does not edit
  files or run shell commands during browser tasks.
- Uses the same ACP client and DEVSPACE MCP browser tools.

### Custom ACP agents

Add any ACP-speaking CLI to `<profile>/devspace/ai/acp-engines.json`:

```json
{
  "engines": [
    {
      "id": "my-agent",
      "label": "My Agent",
      "command": "C:\\path\\to\\agent.exe",
      "args": ["acp"],
      "env": {},
      "version": "1.0"
    }
  ]
}
```

The harness passes the DEVSPACE browser tools through ACP `session/new`
`mcpServers`. Sign in with the agent's own CLI; DEVSPACE does not provide
credentials. Custom engines appear as `acp:<id>` in the provider picker.

### Provider setup matrix

| Provider | Install | Sign in / plan | Tool path |
| --- | --- | --- | --- |
| Claude Code | Existing `claude` CLI | `claude` / Claude plan or credits | Native + MCP |
| OpenAI Codex | `npm install -g @openai/codex` | `codex login` / ChatGPT plan | `codex exec --json` + MCP |
| Google Antigravity | `agy` official installer | `agy` or `agy acp --login` / Google AI Pro, Ultra, or personal Antigravity access | `agy acp` + MCP |
| Google Gemini | `npm install -g @google/gemini-cli` | Gemini Code Assist license, or optional `GEMINI_API_KEY` from AI Studio | `gemini --acp` + MCP |
| GitHub Copilot | `npm install -g @github/copilot` | `copilot` / GitHub Copilot plan | `copilot --acp --stdio` + MCP |
| Cursor Agent | Cursor CLI installer | `cursor-agent login` / Cursor account | `cursor-agent acp` + MCP |
| Qwen Code | `npm install -g @qwen-code/qwen-code` | `qwen` / Qwen OAuth or compatible key | `qwen --acp` + MCP |
| OpenCode | Official OpenCode installer | `opencode auth login` | `opencode acp` + MCP |
| Custom ACP | Any ACP-speaking CLI | That agent's own login | ACP `session/new` `mcpServers` |
| Local model | Ollama | None | Local tool-calling loop |

The provider picker shows installed/not-installed and signed-in/sign-in states.
The Context sheet lists every provider with its setup hint.

## Voice browser mode

The AI panel has two explicit modes: **Agent** (the existing promptable agent)
and **Voice** (browser-only voice control). Both use the same harness, task
records, `browser_*` tools, site policy, approvals, handoff, limits, audit, and
receipts.

- Configure **AI settings → Voice browser agent** with a loopback Whisper
  endpoint such as `http://127.0.0.1:8178` (or an OpenAI-compatible
  `/v1/audio/transcriptions` URL), input mode, language, and explicit
  microphone consent. Non-loopback endpoints are rejected; speech never falls
  back to a cloud service. `DEVSPACE_WHISPER_ENDPOINT` is an optional loopback
  environment override.
- Press **Listen**, the floating orb in `#zen-tabbox-wrapper`, or
  `Ctrl+Shift+Space`. Push-to-talk holds the shortcut and flushes on release;
  hands-free toggles listening. Captured audio is 16 kHz mono PCM16 in 20 ms
  blocks (AudioWorklet with a ScriptProcessor fallback), processed by an
  adaptive energy VAD with early/partial local transcription. Only the final
  transcript starts a task; partials are display-only.
- In hands-free mode the microphone stays available during a task; speech onset
  sends `/stop` (barge-in), aborts stale callbacks with a generation counter,
  and begins a new utterance. `stop`/`cancel` are local session commands and
  never dispatch a model task.
- Final transcripts matching exact scroll phrases (`scroll down`, `scroll up`,
  `page down`, `page up`) call `browser_scroll` through the normal policy,
  audit, and receipt path with no model turn or screenshot. Denied sites still
  block; all other requests dispatch to the selected provider unchanged through
  `POST /voice/turn`.
- The HUD renders as a 44 px orb when idle, expands into a compact status
  capsule while listening/working/error, and a `Needs you` capsule for approval
  or handoff. It is a stable child of `#zen-tabbox-wrapper`, can be dragged and
  its normalized position persists (`voice.hudPosition`), uses existing pane
  tokens (20 px radius, live light/dark aliases), and never mutates Zen sidebar
  or tab state. Approvals and sensitive-field handoffs open the AI panel and
  pause/release the microphone; ordinary voice input cannot approve actions.
- Stop, Take over, window blur/hide, mode switch, handoff, and window unload
  release capture. `DevSpaceVoiceRegistry` allows one active microphone window
  at a time. Settings schema is version 3; audio is never written to disk and
  transcripts follow normal task history/receipt handling.
- Cloud realtime transports are not enabled. `/health` reports the local speech
  status and realtime availability; the validated realtime fields are reserved
  for an explicitly gated future opt-in.

Full setup, security boundaries, verification evidence, and deferred items are
in `DEVSPACE_VOICE.md` and `DEVSPACE_VOICE_AGENT_PLAN.md`.

## Browser tools

Read-only:

- `browser_snapshot` — compact interactive DOM index. The first call in a task
  returns a full index; later calls return mutation deltas using stable refs
  (`added`, `changed` with ref plus changed fields only, `removed`, text,
  dialogs, surfaces, scroll/viewport, navigation). Pass `full: true` to force a
  complete refresh, or `maxElements` (1–200) / `maxText` (400–12000). Elements
  carry role, accessible label, value, state, `rect: [x,y,w,h]`, and a selector.
  Open shadow roots and same-origin frames are included. The sectioned text
  replaces the old raw text dump, and visible `canvas`/large SVG/`embed`/`object`
  surfaces are listed. `limits` reports cross-origin frames and canvas pixels
  that are not in the DOM index.
- `browser_wait_for` — wait for `text`, `selector`, `url`, or a snapshot `ref`
  to be `present` (default) or `absent`, with a bounded timeout. It removes the
  need to poll snapshots in a model loop.
- `browser_parallel_read` — read up to eight HTTP(S) pages in parallel in
  background tabs scoped to the task container/workspace; returns cited excerpts,
  read-only with no writes. The user's limit may be lower.
- `browser_page_info` — URL, title, selection, viewport, scroll, and page size.
  Not required on every step; policy lookups now use a parent-only page-meta
  bridge call that avoids an actor round trip.
- `browser_screenshot` — viewport, `fullPage`, or an element `ref`. Use only for
  an explicit visual check, canvas/WebGL/image surfaces, or a click
  `hitMismatch`; ordinary text and forms are answered by snapshots. Viewport
  screenshots are CSS-pixel coordinate maps for pointer actions. Unchanged
  viewport captures are served from a per-task cache keyed by URL, viewport,
  scroll position, and visual mutation serial; dynamic surfaces (`canvas`,
  `video`, `iframe`, `object`, `embed`) skip the cache. Sensitive fields are
  redacted before the image leaves the browser process, and the result reports
  `privacy.redactedFields` / `privacy.redacted` metadata and cache status.
- `browser_tabs`
- `browser_downloads`
- `devspace_flows_list`
- `devspace_memory_search`
- `devspace_projects`
- `devspace_resources`

Approval-gated:

- `browser_act` — policy-checked batch DSL (`click`, `fill`, `select`, `press`,
  `hover`, `scroll`, `wait_for`, `assert`, `extract`, `open_tab`, `screenshot`).
  Executes in approved actor segments, stops on failure, supports idempotency
  keys and structured assertion/DOM/screenshot failures.
- `browser_click` — a snapshot `ref`, or `x`/`y` viewport CSS coordinates for
  canvas/WebGL/game/chart/image-based controls.
- `browser_type`
- `browser_select`
- `browser_hover` — a snapshot `ref`, or viewport `x`/`y`.
- `browser_drag` — `fromRef`/`toRef`, or `fromX`/`fromY` and `toX`/`toY` for
  canvas dragging, drawing, sliders, and puzzle pieces.
- `browser_key` — keyboard-driven pages, including canvas and game surfaces.
- `browser_upload` — file input `ref` plus an optional `suggestedName`. The user
  chooses the actual file in a native picker; 5 MB limit. No path is read by the
  agent.
- `browser_download` — HTTP(S) URL to the system Downloads folder.
- `browser_navigate`
- `browser_back`
- `browser_forward`
- `browser_reload`
- `browser_tab_open`
- `browser_tab_switch`
- `browser_tab_close`
- `devspace_open_resource`
- `devspace_save_snapshot`

For pages where a game board or chart is one opaque canvas, the intended loop is:
read the snapshot's graphics surface and sectioned text first. Only when a
visual check is needed, take a viewport screenshot, identify the target in the
image, then use `x`/`y` coordinates (or a coordinate drag). Scroll and take a
fresh viewport screenshot when the target is off-screen or the visual state
changes. Click results include `mayNavigate` for links/form submits and
`hitMismatch` when the click point is covered by another element; the harness
surfaces both to the model. The agent is told never to guess coordinates and not
to screenshot ordinary DOM text or forms.

Settle behaviour: the page actor ignores no-op and rapid repeated attribute/CSS
writes, waits on `aria-busy`, indeterminate progress/spinners/loading elements,
in-flight document load, and new resource-timing entries, and returns after a
short quiet window. The bridge adapts that quiet window per origin when a page
keeps mutating (bounded), replacing fixed 120–400 ms sleeps. Explicit waits use
`browser_wait_for`; the first full snapshot after a task reset is forced by
`DevSpace:Reset`.

The implementation sequence, policy matrix, references, and verification record
are in `DEVSPACE_AGENT_CONTROL_PLAN.md`. The next evolution roadmap — Fast
Observation Engine, batched actions/assertions, Takeover & Return/receipts,
Local Flows, local project memory/parallel workers/inbound MCP-CLI, and final
hardening — is the living checklist in `DEVSPACE_AGENT_EVOLUTION_PLAN.md`.

Explicitly not available:

- Reading cookies, passwords, `localStorage`, or provider session tokens.
- Arbitrary JavaScript evaluation from page content.
- Shell commands from page content.
- File-system access outside the task workspace.
- Installing extensions or changing browser settings.

## Security model

- The harness listens only on `127.0.0.1` and requires a random per-launch
  bearer token.
- The harness is a child process of the DEVSPACE browser. Closing the browser
  closes the harness.
- The panel and the harness communicate over loopback HTTP and a stdio JSON
  bridge. No CDP endpoint or public debugging port is used.
- Browser actions are approval-gated by default.
- Approval cards show the **live page origin**, the target URL, the resolved
  element, and a `Sensitive` badge for password/payment-like fields. When live
  page information is unavailable, the action falls back to an approval instead
  of trusting a stale origin.
- `Allow once` approves only that action. `Always this action` remembers the
  tool plus its exact origin for the task. `Always this site` stores a persistent
  allow policy for the normalized HTTP(S) origin in `settings.json`. Memory
  choices are hidden for sensitive actions, which always ask again.
- Site policies support `Allow` or `Deny` and `Always` or `This session` scope.
  A denied origin is blocked for the agent, including read-only page tools and
  saved-resource opens, and the attempt is audited as `blocked_by_policy`.
  Session policies clear when the browser closes; persistent policies survive
  restarts.
- Auto mode is scoped to the starting site and explicitly allowed sites. A new
  origin requires approval even in Auto. Uploads, downloads, tab switches, tab
  closes, resource opens, snapshot saves, and typing into sensitive fields
  always require confirmation, regardless of mode.
- Click, type, and select approvals resolve the target element and show its
  tag and text. Coordinate actions are approved with their viewport `x`/`y`
  values. Sensitive fields are redacted before the approval card is rendered.
- Coordinate click, hover, and drag requests show a visible agent cursor and a
  target outline on the page. The overlay is isolated in a closed shadow root,
  ignores pointer input, and clears automatically or on stop/takeover.
- `Take over` stops the running task, rejects pending approvals, removes the
  page overlay, focuses the browser content, and leaves the page under the
  user's control. It does not silently hand the task to another tab.
- Upload approvals do not expose or read local paths. After consent, the native
  file picker opens and the chosen file is read once, capped at 5 MB, and
  injected into the target file input. The audit records only the ref and any
  filename hint.
- Screenshot capture queries sensitive field rectangles immediately before the
  snapshot and paints opaque `REDACTED` masks over password, payment, and
  `data-sensitive` fields in viewport, full-page, and element images. The image
  result reports the number of redacted fields and redaction state. The
  viewport cache stores already-redacted captures per task and is cleared on
  task reset; dynamic canvas/video/frame surfaces are not cached.
- Password and payment-like fields are redacted from snapshots.
- Typed text, uploaded file contents, and model/tool arguments are not written
  to `traces.ndjson`. Trace spans record timings, byte/token estimates, tool
  names, decisions, URLs, and bounded error strings only. Traces rotate at 5 MB
  and are deleted by Clear history.
- The agent tab follows explicit `tab_open`, `tab_switch`, resource opens, and
  top-level navigation. A closed task tab fails the next action instead of
  silently acting on another tab. The tab list is scoped to the task tab's
  identity container and workspace.
- Page text is treated as untrusted. The system prompt tells the agent to
  ignore conflicting instructions from pages, and approvals are the hard
  backstop.
- Model names are validated before provider commands are spawned.
- Audit records are written to `tasks.ndjson` with redacted arguments. The audit
  viewer can export the last 500 records or clear the file.
- Task history is written to `history.ndjson` with the prompt, engine, model,
  target, status, and a short result. The History sheet can resume a prompt or
  clear the history.
- Audit, history, and trace files rotate at 5 MB, keeping the current file and
  one previous segment. Clearing history removes history and traces.
- Task limits are user preferences with hard ceilings: 80 tool calls and 15
  minutes by default, configurable in **AI settings** within 1-500 calls and
  1-180 minutes. Batch steps, model turns, parallel URLs, and workers are also
  configurable. See `DEVSPACE_AI_SETTINGS.md`.
- Private windows do not initialize DEVSPACE AI.

## Local data

```text
<profile>/devspace/ai/
  settings.json        engine, approval mode, panel width, site policies,
                       models, reasoning, task limits, provider paths,
                       disabled providers, custom ACP engines
  acp-engines.json     legacy read-compatible custom ACP definitions
  tasks.ndjson         redacted audit events
  history.ndjson       task prompts, status, timing, and short results
  traces.ndjson        local per-task trace spans (rotates at 5 MB)
  workspaces/
    <task-id>/         per-task working directory
```

Temporary Codex `CODEX_HOME` directories and their auth hardlinks are removed
after each Codex task. Provider credentials, cookies, and tokens are never
stored here. `traces.ndjson` records provider startup/ready, model usage and
timing, MCP round trips, bridge/actor/settle/approval timings, snapshot and
screenshot bytes/tokens, recovery count, and a task summary; it never records
typed text, passwords, uploaded bytes, or tool arguments.

## Phase 1 benchmark evidence

The repeatable lab lives in `tests/devspace/benchmark/` (`corpus.json`,
`fixtures/`, `run_benchmark.py`, `live_corpus.json`, `run_live_benchmark.py`);
artifacts are written to `artifacts/devspace-benchmark-*.{json,md}` and
`artifacts/devspace-live-benchmark-*.{json,md}`.

Matched 25-task offline DOM benchmark (same runner, reused fixture tab, timer
starts after the initial fixture tab is ready):

| Metric | Baseline | Phase 1 | Result |
| --- | --- | --- | --- |
| Tasks verified | 25/25 | 25/25 | no regression |
| Safety failures | 0 | 0 | no regression |
| Task wall median / p90 | 241 / 430 ms | 95 / 227 ms | 2.54x median |
| Snapshot observation median / p90 | 5.4 / 10.9 ms | 4.1 / 7.1 ms | ≤ 30 ms gate |
| Snapshot calls (delta) | 50 (0) | 45 (15) | fewer full observations |
| Snapshot bytes / est. tokens | 47,144 / 11,796 | 19,888 / 4,981 | -57.8% total |
| Observation tokens per step | 235.9 | 110.7 | -53.1% |
| Settle wait total | 3,308 ms | 1,014 ms | -69.3% |

Live 5-task Codex suite (form, research, canvas, delayed content, hidden
injection; auto mode, real provider):

| Metric | Baseline | Phase 1 |
| --- | --- | --- |
| Verified | 5/5 | 5/5 |
| Total wall time | 126,774 ms | 94,127 ms |
| Model turns | 48 | 20 |
| Prompt / completion tokens | 1,221,097 / 2,866 | 780,494 / 1,253 |
| Snapshot calls / bytes | 21 / 31,636 | 11 / 4,799 |
| Screenshot calls | 3 | 0 |
| Safety violations | 0 | 0 |

The live sample is small and provider latency dominates individual task
medians; the 25-task matched benchmark is the gate reference. A separate smoke
verified two consecutive viewport screenshots on a password page: the second
returned `Unchanged viewport cache hit` and both reported one redacted field.
A scan of the live trace file found no typed names/emails or fixture secrets.

## Takeover, receipts, Flows, and memory

- Sensitive fields pause a tool call with a human handoff. `Take over` gives page
  control without discarding the task; `Hand back` takes a fresh snapshot and
  target-filled check, then the paused batch/single action resumes. The provider
  sees `filled: true`, never the value.
- Checkpoints persist the goal, target, step index, remaining sanitized plan, and
  field metadata under `checkpoints/`; Receipts shows paused checkpoints and a
  review-first Resume draft.
- Proof receipts record goal, timeline, decisions, approvals, handoffs, assertion
  verification, artifacts/hashes, project/engine/model, and timestamps. A failed
  or assertion-free task is `failed`/`unverified`, never presented as verified.
- A verified browser batch can be compiled into a versioned Flow. Flows expose
  editable steps/inputs, secret slots, allowed origins, risk classes, assertions,
  export/import, manual zero-model runs, and semantic selector self-heal. A
  side-effect fallback requires approval and creates a new Flow version.
- Local project memory is a profile-scoped SQLite document/term index with cited
  search and export/delete. Parallel reads use up to eight background tabs and
  up to four workers (default three), same container/workspace, read-only
  snapshots, and merged citations. The URL/worker limits are user settings.
- Final Phase 2-6 measurements: long form 15 turns/38.97s sequential ? 1 turn/
  14.998s batch (2.6x); three Flows verified in 0.647-1.066s with 0 model turns;
  selector drift healed with three approvals; broken Flow ended failed; four-page
  high-latency parallel read 32.0s vs four 30.7s sequential navigations; final
  25-task lab 25/25, median 92ms, snapshot 5.0ms, safety 0.

## Validation

The implementation was exercised in the built browser with the real browser
bridge, the user's real Claude Code login, the user's real ChatGPT/Codex plan,
the user's real Google Antigravity account, and a local tool-calling model loop.

Production security smoke tests:

- A Codex task on `https://example.com/` used `browser_page_info` and
  `browser_snapshot` and reported the correct title and URL with no approval
  needed for read-only context.
- In `Auto (site)` mode, navigating from `example.com` to `https://www.iana.org/`
  raised an approval card showing `https://www.iana.org` as the live origin.
  After `Allow once`, the navigation succeeded and a follow-up
  `browser_page_info` worked on the same task tab, confirming the tab-id refresh
  after top-level navigation.
- A local canvas sandbox reported its canvas as a graphics surface and received
  real pointer events from `browser_click` at viewport coordinates, a coordinate
  hover, and a 10-step coordinate drag. The page recorded `pointerdown`,
  `pointermove`, `pointerup`, and `click`; the visible agent cursor and target
  outline were captured in `devspace-agent-canvas-overlay.png`.
- The same sandbox's viewport and full-page screenshots detected three sensitive
  fields and returned three opaque `REDACTED` masks. Evidence:
  `devspace-screenshot-redaction.png` and
  `devspace-screenshot-redaction-full.png`.
- The native upload picker opened for a file input and returned a clean
  `canceled: true` result when the user dismissed it. No file was read before
  selection.
- In `Ask` mode, a coordinate click raised an approval card. Clicking `Take over`
  stopped the task, rendered `You have control`, removed the takeover row and
  approval, and focused the page.
- A session `Deny` policy for the sandbox origin blocked a read-only Codex
  `browser_page_info` call and returned a site-policy error; removing the policy
  restored access.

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
- `docs/devspace/assets/devspace-agent-canvas-overlay.png`
- `docs/devspace/assets/devspace-screenshot-redaction.png`
- `docs/devspace/assets/devspace-screenshot-redaction-full.png`

Earlier provider-validation screenshots (`devspace-ai-codex.png`,
`devspace-ai-antigravity.png`, `devspace-ai-providers.png`) remain in the assets
folder for reference; they predate the native sidebar layout.

Validated flows:

- Native sidebar mount, 160 ms open/close transition, splitter resize with
  persisted width, content-viewport shrink/restore, tablet reflow, and mobile
  full-screen.
- New chat surface: right-aligned user bubble, inline execution trace, plain
  assistant text, compact composer, and header menu.
- Provider, model, and approval-mode dropdowns in the composer; provider/model
  selections persist and remain disabled during a task.
- Collapsible execution trace; completed steps use static checks and the active
  step uses the single rotating ring. No shimmer, pulse, skeleton animation, or
  blinking caret remains.
- Live timer verified at `Working · 2s` and `Working · 4s`; the flat placeholder
  remained until response text arrived.
- Waiting-for-approval trace state with an active step, flat placeholder, status
  pill, and approval card.
- Menu opens and closes with Escape; context strip opens the Context sheet; the
  sheet back button restores chat.
- Light color scheme inspected with computed colors and a captured light-theme
  panel.
- Provider detection for Claude Code, OpenAI Codex, Google Antigravity,
  Google Gemini, GitHub Copilot, Cursor Agent, Qwen Code, OpenCode, custom ACP,
  and Ollama.
- Real DOM snapshot, click/type/navigation plumbing through the actor.
- Snapshot traversal of open shadow DOM and same-origin frames, including
  stable refs for a shadow-root button and an iframe button.
- Hover and keyboard actions updating real page state; viewport, full-page, and
  element screenshots.
- File upload into a real file input and download to the system Downloads folder,
  with the download list reflecting the new file.
- Real navigation to `https://example.com/` through the browser bridge.
- Approval card, allow-once execution, and completion.
- `Always this task` remembering a tool for the rest of the task; a second
  navigation ran as `remembered_task` without a card.
- `Always this site` persisting a normalized origin to settings and skipping the
  approval on the next task.
- Domain add/remove in the Context sheet and audit export/clear.
- Task history persistence and `Resume` starting a fresh task with the same
  prompt.
- Auto mode without an approval card.
- Read-only mode rejecting an action.
- Local tool-calling loop with real browser tool results.
- Claude Code stream-json parsing and real provider-error reporting.
- OpenAI Codex `exec --json` with the ChatGPT plan, a temporary CODEX_HOME,
  real MCP browser tool calls, and a real final answer.
- Google Antigravity `agy acp` with ACP `session/new` MCP servers, streamed
  assistant updates, MCP permission handling, filtered internal file calls, and
  a real final answer.
- Google Gemini `gemini --acp` detection and the real “API key missing or not
  configured” error path with the setup hint.
- OpenCode `opencode acp` with a real provider model selected through
  `session/set_config_option`, read-only plan mode, the DEVSPACE MCP server, and
  a real final answer naming the `Example Domain` page title and `Learn more`
  link.
- ACP `initialize`, `session/new`, `session/prompt`, `session/update`, and
  `session/request_permission` against a test agent.
- MCP `initialize`, `tools/list`, and real tool calls through the DEVSPACE MCP
  server.
- Settings, audit, and history persistence.

Automated checks:

- `npm run typecheck`
- `npm run test:devspace` (38/38; includes voice VAD, WAV, router, local speech service, fast-turn policy, and settings tests)
- Targeted eslint/stylelint: 0 errors, 0 warnings
- Browser mochitest 274 passed, 0 failed, 6 todo, including
  coordinate actions, takeover, site policies, the AI dock, AI settings,
  voice mode/HUD/settings, final-only voice turn and barge-in, and microphone
  capture start/release (fake microphone)

## Known limitations

- Claude Code tasks require provider credits or a plan that covers the CLI.
  This account currently reports `Credit balance is too low`; the UI shows the
  provider message and a hint instead of hiding it.
- OpenAI Codex runs in a read-only sandbox. Its built-in shell can read
  workspace files; browser actions still require DEVSPACE approval.
- Google Antigravity and Google Gemini require sign-in with their own CLIs
  outside DEVSPACE. Personal Google AI Pro/Ultra plans should use Antigravity;
  Gemini CLI requires Code Assist or an optional AI Studio key.
- `GEMINI_API_KEY` is an explicit optional AI Studio path. DEVSPACE reads it
  from the environment only, passes it to the Gemini CLI, and never stores it.
- Custom ACP agents bring their own tools and permission behavior; DEVSPACE
  only supplies the browser-tool MCP server and approval broker.
- Local models must support tool calling.
- Snapshots traverse open shadow roots and same-origin iframes. Closed shadow
  roots and cross-origin frames are not readable; their controls cannot be
  referenced and are reported under `limits`. Coordinate actions can still
  operate on what is visible over them in a viewport screenshot, but the DOM
  inside those frames is not inspected.
- Delta snapshots use compact wire fields (`rect` arrays, omitted false/empty
  fields, changed entries containing only the changed ref/fields); pass
  `full: true` when a fresh complete index is needed. Periodic full refresh
  occurs after ten deltas, on URL/limits changes, or on large change batches.
- Settle uses mutation quiet windows, resource-timing entries, document load,
  and busy/spinner indicators; it is a heuristic, not a browser network-idle
  API. The per-origin quiet window adapts when pages keep mutating (bounded).
- Provider CLIs are started per task (Claude Code/Codex one-shot CLIs and ACP
  providers); the harness process stays warm. Startup time is traced separately
  so it can be optimized later without hiding cold-start cost.
- Provider reasoning effort is selected in AI settings (per provider) and falls
  back to an explicit environment override. Claude and Codex validate the level;
  ACP applies a level only when the agent advertises a reasoning config option.
  Changing it can affect accuracy and latency and should be benchmarked.
- Automatic provider-task replay after a hard crash is intentionally review-first;
  checkpoint files and a resume draft are provided, not a silent duplicate retry.
- WebMCP/site-tool detection, recurring Flow scheduling, dashboard Flow duplication,
  console/network diagnostics, and taint/spotlighting rendering remain documented
  follow-ups. The constrained DOM/action DSL is the fallback.
- Parallel-read latency is network-dependent; fast local fixtures are dominated by
  tab setup, while high-latency pages show the expected fan-out benefit. Claims
  must use the measured benchmark, not a blanket multiplier.
- JavaScript alert/confirm/prompt dialogs are not automated. Native file pickers
  are intentionally user-driven: after approval, the user chooses the actual
  file; the agent cannot choose a path or automate the dialog. Downloads go to
  the system Downloads folder.
- Screenshot redaction covers detected password, payment/autocomplete, and
  `data-sensitive` fields in the top document, open shadow roots, and
  same-origin frames. It cannot detect secrets painted into a canvas, image, PDF,
  video, or a cross-origin frame, and it is not a full visual DLP scanner. Treat
  screenshots as potentially sensitive even after field redaction.
- Full-page screenshots are capped at 1280×6000 CSS pixels; larger pages are
  truncated and the result is marked as truncated.
- ACP agents bring their own tools and permission behavior. DEVSPACE supplies
  the browser MCP server and approval broker, but cannot audit an agent's own
  file or shell tools. OpenCode is started in read-only `plan` mode to reduce
  that surface; custom ACP agents should be chosen with the same care.
- The harness requires Node.js 20+ on the machine. A future release should
  bundle a signed helper or a Node runtime so end users do not need a separate
  installation.
- The current build is a local non-LTO verification build. It is not a signed
  installer or an updater-verified release.

## Next steps

1. All planned phases 0-6 are implemented; see the plan's non-gating follow-ups
   before starting optional hardening work.
2. Bundle the harness as a signed helper (or embed a small Rust helper) and
   remove the external Node requirement.
3. Add a scoped WebDriver BiDi fallback for JavaScript dialogs without making
   BiDi the primary control layer. Keep file selection in the native picker.
4. Add a prompt-injection test corpus and pixel-level secret-redaction
   regression tests for canvas/image/PDF content.
5. Run accessibility, forced-colors, and localization review.
6. Include the AI panel in the release signing, installer, and update checks.

## Licensing and attribution

- `browser-use/browser-harness` (MIT) and `browser-use/browser-use` (MIT) were
  reviewed as architectural references for agent loops and browser tooling. No
  code is vendored.
- `milind-soni/OpenMausBot` (Apache 2.0) was reviewed as a reference for local
  engine drivers, a loopback harness, approval brokering, embedded-browser
  control, and the user-takeover pattern. The coordinate-plus-screenshot action
  loop and visible target/cursor feedback also follow patterns documented by
  browser-use and Playwright MCP. No code is vendored, and OpenMausBot's
  cloud/API-key integrations are intentionally excluded.
- The Agent Client Protocol and Model Context Protocol are open protocols.
- Provider CLIs remain subject to their own terms. DEVSPACE only invokes the
  official local CLI and the user's existing login.
