# DEVSPACE AI settings, providers, models, and task limits

**Status:** Implemented (2026-12-17; schema version 3 adds validated voice preferences)
**Scope:** Production setup and preference surface for the DEVSPACE browser agent.

This document is the contract for the AI settings that ship in the panel. The
settings are local to the browser profile, validated again by the harness, and
applied to new tasks. No DEVSPACE account is required.

The provider/setup model was informed by OpenMausBot's engine configuration
(local CLIs, provider-owned sign-in, custom ACP engines, model-aware pickers).
No OpenMausBot source is vendored; Browser Harness and OpenMausBot are
architectural references only.

## Goals

1. Let a person set up any supported AI provider from the product, with a clear
   install/sign-in path and an honest readiness state.
2. Keep provider credentials in the provider's own CLI login. DEVSPACE does not
   ask for, render, or store API keys for the built-in engines.
3. Make model and reasoning choices explicit instead of hidden defaults.
4. Replace hardcoded task limits (including the old 80 tool calls and 15
   minutes) with bounded user preferences.
5. Keep one persisted settings file shared by the UI and the local harness.

## Settings file

`<profile>/devspace/ai/settings.json` is versioned and written atomically by the
controller. The harness reads it on demand and invalidates provider detection
when its modification time changes.

```json
{
  "version": 3,
  "engine": "claude-code",
  "approvalMode": "ask",
  "panelWidth": 360,
  "sitePolicies": [],
  "allowedDomains": [],
  "models": { "claude-code": "sonnet" },
  "reasoning": { "claude-code": "high", "codex": "medium" },
  "limits": {
    "maxToolCalls": 80,
    "taskTimeoutMinutes": 15,
    "maxModelTurns": 40,
    "batchMaxSteps": 40,
    "parallelReadUrls": 4,
    "parallelReadConcurrency": 3
  },
  "providers": {
    "paths": { "claude-code": "C:\\Tools\\claude.exe" },
    "disabled": ["cursor"],
    "custom": [
      {
        "id": "my-agent",
        "label": "My Agent",
        "command": "C:\\Tools\\my-agent.exe",
        "args": ["acp"]
      }
    ]
  },
  "voice": {
    "mode": "agent",
    "inputMode": "push-to-talk",
    "speechBackend": "local",
    "localEndpoint": "",
    "language": "auto",
    "consent": false,
    "realtimeProvider": "off",
    "realtimeModel": "",
    "livePageUpdates": false,
    "hudPosition": null
  }
}
```

Settings live in `<profile>/devspace/ai/settings.json`, written atomically and
re-validated by the harness. Unknown fields are ignored. Unknown provider IDs,
unsafe paths, control characters, oversized values, invalid model names, and
malformed custom entries are dropped. A malformed file falls back to defaults
instead of breaking the panel.

### Version migration

- Version 0/1 files keep `engine`, `approvalMode`, `panelWidth`, `sitePolicies`,
  `allowedDomains`, and `models`.
- New fields are filled from defaults: `reasoning`, `limits`, `providers`,
  `voice`, and `version: 3`.
- Session-scoped site policies are intentionally not persisted.
- Invalid voice values are dropped or defaulted: mode must be `agent` or
  `voice`; input mode `push-to-talk` or `hands-free`; endpoint must be a
  credential-free loopback HTTP(S) URL; language `auto` or safe language code;
  HUD position is clamped to normalized 0–1 coordinates. Provider API keys are
  never accepted in settings.

## Providers

The settings view is a provider setup surface, not a list of fake install
buttons. Each provider reports:

- readiness: Ready, Not installed, Sign in, Not enabled, or Disabled
- version, resolved binary, and auth method when available
- the install command and sign-in command where one exists
- a setup-guide link
- capability metadata: browser tools, vision, reasoning levels, model discovery

| Provider | How it is connected | Notes |
| --- | --- | --- |
| Claude Code | `claude` CLI + `claude` sign-in | `--model`, `--effort`, `--max-turns` are wired |
| OpenAI Codex | `codex` CLI + `codex login` | model, reasoning effort, isolated `CODEX_HOME` |
| Google Antigravity | `agy acp` | ACP session |
| Google Gemini | `gemini --acp` | ACP session, own sign-in/env |
| GitHub Copilot | `copilot --acp --stdio` | ACP session |
| Cursor Agent | `cursor-agent acp` | ACP session |
| Qwen Code | `qwen --acp` | ACP session |
| OpenCode | `opencode acp` | ACP session |
| Local model | Ollama HTTP endpoint | model list from `/api/tags`; URL override supported |
| Custom ACP | local command + args | added from settings, user-managed sign-in |

### Setup flow

1. Choose a provider in **AI settings**. The provider dropdown configures that
   provider; **Use for new tasks** makes a ready provider active.
2. Read the exact state and the install/sign-in commands.
3. Copy a command, run it in a terminal, and complete the provider's own login.
4. Return to the panel and press **Check providers**.
5. Choose a model and reasoning level, then send a task.

The panel never spawns an undocumented installer and never asks for a password
or API key. Provider auth stays in the provider's CLI, which also means removing
a DEVSPACE profile does not silently revoke the person's Claude/ChatGPT/GitHub
login.

### Custom binaries and URLs

The **Custom binary or URL** field overrides auto-detection for the selected
provider. It is useful for versioned builds, wrappers, and non-standard install
locations. Leaving the field empty and pressing **Auto** returns to `PATH`
detection. For the local provider the same field is an Ollama base URL.

An invalid override is shown as an error on that provider and never falls back
silently, so the person knows why the provider is unavailable.

### Disabling providers

Disabling a provider stops detection costs and removes it from task use without
deleting its settings. Re-enabling runs detection again.

### Custom ACP engines

Custom engines are for local agent CLIs that speak ACP over stdio. The command
is parsed into an executable plus arguments without shell interpolation. The
agent is launched in a per-task workspace and gets the DEVSPACE MCP server. It
must be signed in with its own CLI. Custom engines are capped at ten entries and
each command/argument is length- and control-character checked.

The legacy `acp-engines.json` file remains read-compatible for existing
installations. New entries are written to `settings.json`.

## Models and reasoning

- Model is stored per provider (`models[providerId]`) and passed to the provider.
- An empty model means "provider default".
- Claude models accept `low`, `medium`, `high`, `xhigh`, and `max`.
- Codex accepts `low`, `medium`, `high`, and `xhigh`.
- ACP agents can expose a model/reasoning config option in their session; the
  harness applies the selected level when the agent advertises one.
- Ollama models use the local provider's own runtime; reasoning is not invented.
- The panel shows capability text so "tools", "vision", and "reasoning" are not
  presented as universal when the provider does not report them.

The model field remains free text with provider suggestions. A new model does
not require a DEVSPACE release.

## Task limits

Every limit is a new-task preference with a hard ceiling enforced by the
harness. The UI and JSON file can never turn a limit off.

| Key | Default | Range | Enforced at |
| --- | ---: | ---: | --- |
| `maxToolCalls` | 80 | 1-500 | every MCP/browser tool call |
| `taskTimeoutMinutes` | 15 | 1-180 | task wall clock |
| `maxModelTurns` | 40 | 1-200 | Claude `--max-turns` and the local tool loop; other providers use their own limits |
| `batchMaxSteps` | 40 | 1-100 | `browser_act` batches; hard actor ceiling is 100 |
| `parallelReadUrls` | 4 | 1-8 | `browser_parallel_read` URL count |
| `parallelReadConcurrency` | 3 | 1-4 | background read workers |

Defaults match the previous behavior, so this is a compatibility-preserving
change. Raising a limit is an explicit user choice; lowering it stops a runaway
task sooner. Errors name the limit and tell the person where to change it.

Current task usage (`toolCalls`/`maxToolCalls`, `modelTurns`/`maxModelTurns`) is
returned by `/health` and shown in the limits section. Values saved while a task
is running apply to the next task; the running task keeps its snapshotted limits.

## Voice browser agent

**AI settings → Voice browser agent** is part of the same versioned settings
surface. It shows the local Whisper endpoint status and copyable loopback setup
command, validates and saves:

- Input mode: `push-to-talk` (default) or `hands-free`.
- Language: `auto` or a bounded language code.
- Local Whisper endpoint: a loopback URL such as `http://127.0.0.1:8178`
  (whisper.cpp `/inference`) or an OpenAI-compatible
  `/v1/audio/transcriptions` endpoint.
- Microphone consent: explicit `consent` checkbox; capture cannot start
  without it.
- HUD position: normalized `{x, y}` persisted after dragging and clamped on
  window/layout changes.
- Reserved realtime fields (`speechBackend`, `realtimeProvider`,
  `realtimeModel`, `livePageUpdates`) are validated for forward compatibility;
  cloud realtime is reported unavailable and never stores credentials.

`DEVSPACE_WHISPER_ENDPOINT` can supply an otherwise unset loopback endpoint via
the harness environment. Invalid or non-loopback values fail closed in the
controller and harness; no cloud fallback exists. Full behavior and security
boundaries are in `DEVSPACE_VOICE.md`.

## Security and privacy

- Provider setup commands are text shown to the person. They are never executed
  by the browser.
- Custom ACP commands and binary paths are user-entered local configuration.
  They are length/character validated, but the user is responsible for choosing
  an executable they trust.
- The harness strips foreign provider API keys from child environments. ACP
  providers receive only their allowlisted environment variables.
- Limits and reasoning levels are normalized on both sides. A crafted
  `settings.json` cannot exceed hard ceilings or inject control characters.
- The settings file contains no passwords, typed values, cookies, or page
  content. Site policies and model preferences are local metadata.
- Disabling a provider and clearing a custom path are non-destructive; no
  provider account data is deleted.

## UX

- **AI settings** is a first-class panel view in the menu.
- The setup card is also reachable from the "Set up an engine" empty state.
- Provisioning commands have Copy buttons; the setup guide opens in a tab.
- Provider readiness is visible before a task starts.
- Limit fields show the current task's usage where available.
- Custom engines show their label and exact command with a Remove action.
- All views use the existing Zen tokens, 20 px page radii, and live light/dark
  inheritance.

## Verification

Automated:

- `tests/devspace/devspace_ai_settings.test.mjs`: defaults, clamping, unsafe
  input rejection, migration, and voice endpoint/language/consent/HUD
  validation.
- `tests/devspace/devspace_harness.test.mjs`: `/health` settings contract,
  disabled providers, custom paths, custom engines, limit policy, MCP schema
  ceilings.
- `tests/devspace/devspace_voice.test.mjs`: voice VAD, WAV/resampler, command
  routing, local speech service, and `/voice/turn` policy parity.
- `engine/zen/tests/devspace/browser_devspace_store.js`: settings view mount,
  menu route, default/edited/reset limit round trip, voice mode/HUD/settings,
  controller final-only/barge-in/stop, and fake-microphone capture start/stop.

Commands:

```sh
npm run test:devspace
npm run typecheck
npm run tokens -- --check
cd engine && ./mach lint -l eslint -l stylelint zen/devspace zen/tests/devspace
cd engine && ./mach mochitest --headless zen/tests/devspace
```

## Deferred

- Direct OpenAI/Anthropic-compatible HTTP providers with in-app API key entry
  are not shipped. The built-in path is provider CLI sign-in; custom ACP engines
  cover most local agents without storing new secrets.
- Provider catalog refresh is on demand. ACP agents advertise models during a
  session; a full background model-catalog cache is not claimed.
- Automatic installation of provider CLIs is intentionally not implemented.
- Voice mode ships local Whisper setup through a validated loopback endpoint;
  managed Whisper binary/model download and cloud realtime credentials are not
  implemented. Cloud realtime stays unavailable and no keys are stored.
