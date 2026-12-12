# DEVSPACE AI Browser

Updated: 2026-12-12

## Status

DEVSPACE AI is implemented as a local, self-hosted browser agent. It is not a
hosted AI service and does not include DEVSPACE-paid inference.

The working vertical slice covers:

- A right-side AI panel with chat, activity, context, approvals, and stop.
- A local harness process managed by DEVSPACE.
- A Firefox-native browser bridge for snapshots, clicks, typing, selection,
  scrolling, navigation, tabs, screenshots, project/resource access, and
  snapshots.
- Claude Code through the user's existing CLI login.
- OpenAI Codex through the user's ChatGPT plan and `codex login`.
- Google Antigravity through the user's Google account and `agy acp`.
- Google Gemini through Gemini Code Assist or an optional AI Studio
  `GEMINI_API_KEY` already present in the user's environment.
- Any additional ACP agent configured in `acp-engines.json`.
- Local tool-calling models through Ollama.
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
  DevSpaceAIController
    DevSpaceAIPanel           right-side UI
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
- Choose an engine in the status bar.
- Ask a question or describe a task.
- The agent sees only the current tab unless it switches tabs with approval.
- Read-only actions run automatically. Navigation, clicks, typing, tab changes,
  resource opens, and snapshots follow the selected approval mode:
  - `Ask before actions` (default)
  - `Auto-allow actions`
  - `Read-only`
- Closing the panel stops an active task. This prevents background browser
  actions.
- The `Context` tab shows the project, tab, identity, engine, harness, data
  folder, and approval mode.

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
- Uses a local tool-calling loop with the core browser tools
  (`browser_snapshot`, `browser_click`, `browser_type`, `browser_navigate`).
  The full tool set is available through the MCP/Claude path.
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
| Custom ACP | Any ACP-speaking CLI | That agent's own login | ACP `session/new` `mcpServers` |
| Local model | Ollama | None | Local tool-calling loop |

The provider picker shows installed/not-installed and signed-in/sign-in states.
The Context tab lists every provider with its setup hint.

## Browser tools

Read-only:

- `browser_snapshot`
- `browser_page_info`
- `browser_screenshot`
- `browser_tabs`
- `devspace_projects`
- `devspace_resources`

Approval-gated:

- `browser_click`
- `browser_type`
- `browser_select`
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
- Click, type, and select approvals resolve the target element and show its
  tag and text. Sensitive fields are redacted before the approval card is
  rendered.
- Password and payment-like fields are redacted from snapshots.
- Typed text is not written to the audit log.
- Page text is treated as untrusted. The system prompt tells the agent to
  ignore conflicting instructions from pages, and approvals are the hard
  backstop.
- Audit records are written to `tasks.ndjson` with redacted arguments.
- Private windows do not initialize DEVSPACE AI.

## Local data

```text
<profile>/devspace/ai/
  settings.json        engine, approval mode, panel width
  acp-engines.json     optional custom ACP command definitions
  tasks.ndjson         redacted audit events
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

Evidence:

- `docs/devspace/assets/devspace-ai-empty.png`
- `docs/devspace/assets/devspace-ai-task.png`
- `docs/devspace/assets/devspace-ai-approval.png`
- `docs/devspace/assets/devspace-ai-approved.png`
- `docs/devspace/assets/devspace-ai-codex.png`
- `docs/devspace/assets/devspace-ai-antigravity.png`
- `docs/devspace/assets/devspace-ai-providers.png`

Validated flows:

- Panel mount, open, close, responsive bounds, and live-page overlay.
- Provider detection for Claude Code, OpenAI Codex, Google Antigravity,
  Google Gemini, custom ACP, and Ollama.
- Real DOM snapshot, click/type/navigation plumbing through the actor.
- Real navigation to `https://example.com/` through the browser bridge.
- Approval card, allow-once execution, and completion.
- Auto mode without an approval card.
- Read-only mode rejecting an action.
- Local tool-calling loop with a real browser tool result.
- Claude Code stream-json parsing and real provider-error reporting.
- OpenAI Codex `exec --json` with the ChatGPT plan, a temporary CODEX_HOME,
  real MCP browser tool calls, and a real final answer.
- Google Antigravity `agy acp` with ACP `session/new` MCP servers, streamed
  assistant updates, MCP permission handling, filtered internal file calls, and
  a real final answer.
- Google Gemini `gemini --acp` detection and the real “API key missing or not
  configured” error path with the setup hint.
- ACP `initialize`, `session/new`, `session/prompt`, `session/update`, and
  `session/request_permission` against a test agent.
- MCP `initialize` and `tools/list` handshake.
- Settings and audit persistence.

Automated checks:

- `npm run typecheck`
- `npm run test:devspace` (15/15)
- Targeted eslint/stylelint: 0 errors, 0 warnings
- Browser mochitest 33/33, including the AI surface mount check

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
- Snapshots cover the top frame only; open shadow DOM and cross-origin iframes
  are not traversed.
- Native file pickers and some download prompts are not automated. A future
  WebDriver BiDi fallback can cover these without becoming the primary control
  layer.
- The harness requires Node.js 20+ on the machine. A future release should
  bundle a signed helper or a Node runtime so end users do not need a separate
  installation.
- The current build is a local non-LTO verification build. It is not a signed
  installer or an updater-verified release.

## Next steps

1. Bundle the harness as a signed helper (or embed a small Rust helper) and
   remove the external Node requirement.
2. Add more provider presets (GitHub Copilot, Cursor, Qwen, OpenCode) and
   validate them against their real ACP/native interfaces.
3. Add per-domain allowlists and remembered approvals.
4. Add a WebDriver BiDi fallback for native file dialogs and edge-case frames.
5. Add a prompt-injection test corpus and secret-redaction regression tests.
6. Run accessibility, forced-colors, and localization review.
7. Include the AI panel in the release signing, installer, and update checks.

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
