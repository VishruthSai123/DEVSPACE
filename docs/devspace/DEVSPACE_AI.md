# DEVSPACE AI Browser

Updated: 2026-12-13

## Status

DEVSPACE AI is implemented as a local, self-hosted browser agent. It is not a
hosted AI service and does not include DEVSPACE-paid inference.

The working vertical slice covers:

- A native right-side AI sidebar with a clean chat surface, inline execution
  trace, context strip, history/audit sheets, approvals, and stop. It is a flex
  sibling of the browser content area, so opening it shrinks the webpage instead
  of covering it.
- A compact composer with provider, model, and approval-mode dropdowns.
- Ongoing-work UI: collapsible execution trace, one rotating active indicator,
  live elapsed time, token streaming, and flat placeholders. No shimmer, pulse,
  skeleton animation, or blinking caret.
- A local harness process managed by DEVSPACE.
- A Firefox-native browser bridge for snapshots (including open shadow DOM and
  same-origin frames), clicks, typing, selection, scrolling, hover, drag,
  keyboard input, navigation, tabs, viewport/full-page/element screenshots,
  uploads, downloads, project/resource access, and snapshots.
- Live-origin approval memory for the current task and allowed sites, with a
  domain allowlist editor, scoped Auto mode, and an audit viewer with export and
  clear. History can be resumed or cleared.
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

- Open with the `AI` button in the dashboard top bar, the sparkles button in the
  Zen sidebar, or `Ctrl+Shift+A`.
- The assistant docks as a native right sidebar. Opening it shrinks the webpage
  and dashboard instead of covering them; closing it restores the viewport.
- The docked sidebar starts below the browser top bar, so the window controls
  remain above it. The dashboard top bar and AI header share the same 86 px
  total height and 22 px inset. The AI panel is a flush 360 px pane with a
  1 px divider and no internal gutter. Opening and closing animate width and
  opacity over 160 ms.
- The AI panel has no separate color theme. It uses the same live Zen canvas,
  toolbar, card, border, and text variables as the dashboard, and its action
  buttons use the user's Zen accent, so light/dark mode and theme mods apply
  to both surfaces together.
- The docked panel is height-constrained by the browser content area. The
  transcript owns the scroll, the composer stays pinned at the bottom, and a
  long agent run cannot grow the tab or push the composer off-screen.
- On desktop, drag the splitter to resize the sidebar between 320 and 560 px.
  Pointer movement is coalesced into one animation frame, transitions are
  disabled while dragging, and the final width is applied from the pointer
  position and persisted. The splitter is keyboard-resizable with Left/Right
  and Home/End. Tablet widths use a fixed 300–340 px pane, and narrow windows
  switch to a full-screen AI surface with safe-area handling.
- Choose an engine and optionally a model in the composer. The model field
  accepts aliases (`sonnet`, `haiku`), provider model IDs, or an ACP model ID;
  leave it on `Auto` to use the provider default.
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
  `Always this site` stores the origin in the allowed-sites list.
- The header menu opens `Plan & activity`, `Context & sites`, `History`, and
  `Audit log` sheets. Each sheet has a back button; `Escape` also returns to
  chat. The context strip under the header opens the Context sheet directly.
- The `Context` sheet edits allowed sites, refreshes the page context, checks
  engines, and opens the data folder.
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
- Runs headless with `--output-format stream-json`, a strict MCP config, and an
  explicit MCP tool allowlist.
- API-key environment variables are stripped before the CLI starts.
- Provider errors are shown verbatim with a billing/plan hint. DEVSPACE does not
  claim access to a provider balance it cannot see.

### Local model

- Detected from `127.0.0.1:11434` (Ollama).
- Uses a local tool-calling loop with snapshots, navigation, hover, keyboard
  input, screenshots, uploads, downloads, and page information.
- No network calls leave the computer.
- Tool-calling quality depends on the installed model.

### OpenAI Codex

- Detected from the local `codex` CLI.
- Uses the existing ChatGPT plan login (`codex login status`).
- Runs `codex exec --json` with a temporary `CODEX_HOME` containing a hardlink
  to the official CLI's `auth.json`. DEVSPACE does not read or copy the auth
  file; Codex reads it as the official CLI.
- A generated `config.toml` adds the DEVSPACE MCP server with
  `default_tools_approval_mode = "approve"`. Browser actions still go through
  the DEVSPACE approval broker.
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

## Browser tools

Read-only:

- `browser_snapshot` — includes open shadow DOM and same-origin frames.
- `browser_page_info`
- `browser_screenshot` — viewport, `fullPage`, or an element `ref`.
- `browser_tabs`
- `browser_downloads`
- `devspace_projects`
- `devspace_resources`

Approval-gated:

- `browser_click`
- `browser_type`
- `browser_select`
- `browser_hover`
- `browser_drag`
- `browser_key`
- `browser_upload` — local file to a file input, 5 MB limit.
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
  tool plus its exact origin for the task. `Always this site` stores the
  normalized HTTP(S) origin in `settings.json`; allowed origins can be removed
  in the Context sheet.
- Auto mode is scoped to the starting site and explicitly allowed sites. A new
  origin requires approval even in Auto. Uploads, downloads, tab switches, tab
  closes, resource opens, snapshot saves, and typing into sensitive fields
  always require confirmation, regardless of mode.
- Click, type, and select approvals resolve the target element and show its
  tag and text. Sensitive fields are redacted before the approval card is
  rendered.
- Upload approvals show the full local path that will be read. Uploads are
  capped at 5 MB and protected locations (the profile, AppData/Application
  Support, `.ssh`/`.aws`/`.config`-style directories, and private key or
  credential files) are rejected.
- Password and payment-like fields are redacted from snapshots.
- Typed text and uploaded file contents are not written to the audit log.
- The agent tab follows explicit `tab_open`, `tab_switch`, and resource opens.
  A closed task tab fails the next action instead of silently acting on another
  tab. The tab list is scoped to the task tab's identity container and
  workspace.
- Page text is treated as untrusted. The system prompt tells the agent to
  ignore conflicting instructions from pages, and approvals are the hard
  backstop.
- Model names are validated before provider commands are spawned.
- Audit records are written to `tasks.ndjson` with redacted arguments. The audit
  viewer can export the last 500 records or clear the file.
- Task history is written to `history.ndjson` with the prompt, engine, model,
  target, status, and a short result. The History sheet can resume a prompt or
  clear the history.
- Audit and history files rotate at 5 MB, keeping the current file and one
  previous segment.
- Every task is limited to 80 browser tool calls and 15 minutes.
- Private windows do not initialize DEVSPACE AI.

## Local data

```text
<profile>/devspace/ai/
  settings.json        engine, approval mode, panel width, allowed sites, models
  acp-engines.json     optional custom ACP command definitions
  tasks.ndjson         redacted audit events
  history.ndjson       task prompts, status, timing, and short results
  workspaces/
    <task-id>/         per-task working directory
```

Temporary Codex `CODEX_HOME` directories and their auth hardlinks are removed
after each Codex task. Provider credentials, cookies, and tokens are never
stored here.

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
- `npm run test:devspace` (21/21)
- Targeted eslint/stylelint: 0 errors, 0 warnings
- Browser mochitest 104/104 passed, including the native AI sidebar, 160 ms
  transition, header alignment, overlay tokens, content-resize checks, and the
  AI empty/active transcript state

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
  referenced.
- JavaScript alert/confirm/prompt dialogs and native file pickers are not
  automated. Uploads use a file path approved by the user; downloads go to the
  system Downloads folder.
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

1. Bundle the harness as a signed helper (or embed a small Rust helper) and
   remove the external Node requirement.
2. Add a scoped WebDriver BiDi fallback for JavaScript dialogs and native file
   pickers without making BiDi the primary control layer.
3. Add a prompt-injection test corpus and secret-redaction regression tests.
4. Run accessibility, forced-colors, and localization review.
5. Include the AI panel in the release signing, installer, and update checks.

## Licensing and attribution

- `browser-use/browser-harness` (MIT) and `browser-use/browser-use` (MIT) were
  reviewed as architectural references for agent loops and browser tooling. No
  code is vendored.
- `milind-soni/OpenMausBot` (Apache 2.0) was reviewed as a reference for local
  engine drivers, a loopback harness, and approval brokering. No code is
  vendored, and its cloud/API-key integrations are intentionally excluded.
- The Agent Client Protocol and Model Context Protocol are open protocols.
- Provider CLIs remain subject to their own terms. DEVSPACE only invokes the
  official local CLI and the user's existing login.
