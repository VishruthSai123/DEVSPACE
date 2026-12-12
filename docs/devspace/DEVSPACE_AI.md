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
- Local tool-calling models through Ollama.
- Approval-gated actions, read-only mode, auto mode, audit logging, and
  provider-error reporting.
- A stdio MCP server for external MCP-capable agents.

The engine layer is deliberately limited to official local CLIs. DEVSPACE never
asks for an API key, never reads provider cookies, and never stores provider
credentials.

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
        Ollama                local tool-calling model
        MCP stdio server      external agents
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

### Codex

Codex is detected but not enabled for browser tools in this build. Its MCP and
approval behavior has not been validated against the local CLI. The UI shows it
as not ready rather than offering a broken engine.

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
  tasks.ndjson         redacted audit events
  workspaces/
    <task-id>/         per-task working directory
```

Provider credentials, cookies, and tokens are never stored here.

## Validation

The implementation was exercised in the built browser with the real browser
bridge, a local tool-calling model loop, and the user's real Claude Code login.

Evidence:

- `docs/devspace/assets/devspace-ai-empty.png`
- `docs/devspace/assets/devspace-ai-task.png`
- `docs/devspace/assets/devspace-ai-approval.png`
- `docs/devspace/assets/devspace-ai-approved.png`

Validated flows:

- Panel mount, open, close, responsive bounds, and live-page overlay.
- Engine detection for Claude Code and Ollama.
- Real DOM snapshot, click/type/navigation plumbing through the actor.
- Real navigation to `https://example.com/` through the browser bridge.
- Approval card, allow-once execution, and completion.
- Auto mode without an approval card.
- Read-only mode rejecting an action.
- Local tool-calling loop with a real browser tool result.
- Claude Code stream-json parsing and real provider-error reporting.
- MCP `initialize` and `tools/list` handshake.
- Settings and audit persistence.

Automated checks:

- `npm run typecheck`
- `npm run test:devspace` (15/15)
- Targeted eslint/stylelint: 0 errors, 0 warnings
- Browser mochitest includes the AI surface mount check

## Known limitations

- Claude Code tasks require provider credits or a plan that covers the CLI.
  This account currently reports `Credit balance is too low`; the UI shows the
  provider message and a hint instead of hiding it.
- Codex browser tools are not enabled.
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
2. Validate and enable Codex, ACP, and additional local engines.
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
