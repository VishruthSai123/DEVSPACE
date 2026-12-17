# DEVSPACE Voice Realtime Browser Agent: Research and Architecture Plan

**Status:** Research complete; local browser-only voice workflow implemented
(V0–V4 and V6, 2026-12-17). V5 provider-native cloud realtime remains gated
and is not enabled in this build.
**Date:** 2026-12-17
**Scope:** Add a browser-only realtime voice browser-use mode alongside the existing
promptable agent. No desktop, OS, app, or full-screen computer control.

## 1. Research findings

### Sources inspected

| Source | Ref | Relevance |
| --- | --- | --- |
| `saadkamal/opensky` | `df745a1` (2026-12-17), v0.8.0, MIT | Primary OpenSky implementation: Electron UI, local Whisper, local command routing, realtime providers |
| `Abhishek764/opensky` | `b9588d8` (2026-12-17), MIT | Independent Python/PySide6 implementation; Parakeet/Whisper early transcription, streamed actions, screenshot settling |
| `wr-web/openskydive` | `4bc39ff` (2026-12-17), Apache-2.0 | Research reference for policy gateways, continuous sessions, observation binding, and trust boundaries |

Source behavior was read from repository code and docs. The latency numbers in
OpenSky's docs are author-reported measurements on specific hardware; they were
not independently reproduced here and are treated as targets to validate, not
guarantees.

### 1.1 What OpenSky actually does

`saadkamal/opensky` is the active OpenSky repository matching the "control your
desktop by voice or text" description. Its desktop stack is:

```text
Electron bar / overlay / settings
        | IPC
        v
Main process controller
  - Speech / ChatCompletions / Codex / Gemini / OpenAI Realtime / local models
  - Guard and approval broker
  - Desktop driver and overlay
  - Local Whisper server supervisor
```

Key workflows read from source:

1. **Audio capture**
   - `app/audio.js`: an `AudioWorkletProcessor` converts microphone input to
     mono PCM16 blocks every 20 ms at the provider's native rate.
   - `app/bar.js` sends each block to the main process. It checks for a missing
     audio stream (blocks stop) and releases capture on stop/error.
2. **Local speech VAD and early transcription** (`app/speech.js`)
   - Energy VAD works on 20 ms blocks.
   - Speech becomes active after 4 loud blocks; short pre-roll is retained.
   - The local-Whisper path ends an utterance after 13 quiet blocks (260 ms).
     At quiet block 6 it starts an early Whisper request during the remaining
     140 ms pause; if speech resumes, that early request is aborted/discarded.
   - Partial transcripts start after 15 loud blocks and are display-only. Early
     attempts are capped (at most two, only clips up to 3 seconds). A final
     utterance is capped at 30 seconds. Stop cancels pending work.
   - Result: transcription overlaps the end-of-speech pause instead of starting
     after it.
3. **Local Whisper supervision** (`app/whisper.js`)
   - Spawns `whisper-server` on a random loopback port with a random request path
     as a shared secret; the path keeps web pages from calling the local STT
     server.
   - Checks `/health`, then warms the model with a silence transcription.
   - Keeps stdin open so the server exits if the app crashes; retries/falls back
     to a compatible binary on illegal-instruction crashes; kills on close.
4. **Routing and fast commands** (`app/chat-completions.js`, `app/commands.js`,
   `app/main.js`)
   - A final local transcript is first checked against saved workflows, local
     commands, numbered-control commands, and local pointing. A recognized
     command executes with zero model calls and zero screenshots; anything else
     attaches a screenshot (and optional local OCR/control hint) and calls the
     selected model or gateway.
   - Only final transcripts start work. Partials never trigger actions.
   - Provider loops cap model turns (20 in the chat/realtime paths), require
     native tool calls, deduplicate call IDs, and attach a fresh screenshot after
     each batch.
5. **Realtime provider loops** (`app/realtime.js`, `app/gemini.js`)
   - OpenAI Realtime: server VAD (270 ms silence, 300 ms prefix padding),
     text-only output modality, continuous mic audio, latest screenshot uploaded
     at speech start and again at the pause if changed. Complete validated tool
     calls can start as soon as they arrive during a response; later calls wait
     for `response.done`, run sequentially, and are followed by one response
     request. Interrupt increments a generation, cancels the provider response,
     clears queued audio, and ignores stale events.
   - Gemini Live: streams mic audio, samples screen updates about once per
     second only when the frame changes, can send inline image updates, and runs
     validated tool-call batches. Barge-in cancels the turn and stale responses
     are ignored.
6. **Safety and interruption** (`app/main.js`, `app/controls/guard.js`,
   `app/controls/review.js`)
   - One action owner at a time. Approvals re-check the foreground target and
     pixels after confirmation; duplicate/ineffective actions pause rather than
     retry blindly.
   - Moving the pointer beyond a small threshold, typing, or focusing the bar
     pauses a model turn for user takeover. Stop increments an epoch, cancels the
     active provider/turn, rejects pending work, and releases capture.
   - While a yes/no review is open, local speech is routed only to a constrained
     local answer recognizer, never to the AI provider.
7. **Why it feels fast**
   - Streaming audio/video with a realtime provider avoids repeated request
     round trips.
   - Early/partial Whisper overlaps endpointing.
   - Final local commands bypass model and screenshot latency entirely.
   - Predictable action batches trigger automatic screen refresh instead of the
     model spending a turn asking to look.
   - Complete tool calls begin during streaming; provider sessions and local
     models stay warm.

### 1.2 What must not be copied directly

- OpenSky controls the whole desktop (mouse, keyboard, windows, apps,
  accessibility APIs, OS screenshot). DEVSPACE must remain **browser-only**.
- OpenSky's realtime mode streams microphone audio and screen frames to a hosted
  provider while the session is open. DEVSPACE should keep local-only as the
  default, require explicit opt-in for any cloud route, and never share outside
  the active task tab.
- OpenSky stores hosted API keys in the OS keychain or environment; DEVSPACE's
  current contract does not store API keys for built-in engines. Cloud realtime
  credentials need a separate explicit decision.
- OpenSky's UI is a separate always-on-top Electron bar over other apps.
  DEVSPACE should use a native browser-chrome HUD that never controls or covers
  another application.
- `Abhishek764/opensky` demonstrates a faster local stack (Parakeet CPU STT,
  early transcription, streamed action execution, settle checks, persistent
  Codex session) worth borrowing as patterns, not code. `openskydive` reinforces
  the need for a policy/execution gate owned by the client, observation binding,
  and cancellation generations.

## 2. Target DEVSPACE architecture

### 2.1 Two explicit modes

| Mode | Behavior |
| --- | --- |
| **Agent** | Existing promptable browser agent, unchanged: typed composer, same engines, tools, approvals, Flows, receipts, memory |
| **Voice** | Realtime voice browser-use mode: press-to-talk or opt-in hands-free VAD, local Whisper by default, optional opt-in cloud realtime transport, same browser tools and policy |

Both modes use the same harness, task record, browser bridge, policy engine,
approval broker, receipts, audit log, and site/container/workspace boundaries.
Voice mode is not a second unrestricted action path.

### 2.2 Component map

```text
browser.xhtml chrome window
  DevSpaceAIController (existing)
    - settings v3, mode switch, task lifecycle integration
  DevSpaceVoiceController (new)
    - session state machine, turn/generation ownership, barge-in
    - orchestrates capture, STT, HUD, panel, and harness turns
  DevSpaceAIPanel (existing, extended)
    - Agent | Voice mode, voice status, partial/final transcript, mic/stop
    - approvals/handoff still use existing cards; voice auto-opens panel
  DevSpaceVoiceHud (new)
    - root-level floatable orb/capsule in #zen-tabbox-wrapper
    - mic indicator, level, status, Stop, Take over, Open
  Voice capture host (V0 decision)
    - normal-permission content page/extension origin + AudioWorklet
    - sends 20 ms PCM16 blocks only to DevSpaceVoiceController
  DevSpaceVoiceRegistry (parent process)
    - single active microphone window; stop/release on focus/close

DevSpaceAIHarness (existing local Node process)
  HTTP/SSE loopback with bearer token (existing auth model)
    /health, /task, /stop, /approval, ... (existing)
    /voice/transcribe  (new, local STT adapter)
    /voice/turn        (new, or /task extension; fast route + agent dispatch)
    /voice/* session status/settings validation
  Voice service modules
    - local Whisper supervisor / custom loopback endpoint
    - deterministic browser-command router (policy mediated)
    - optional provider realtime adapter (later phase)
  MCP server + browser_* tools (unchanged policy surface)

DevSpaceAIBridge -> DevSpaceAgentChild -> gBrowser/browsingContext
  unchanged execution path: no new privileged page script access
```

### 2.3 Voice session state machine

Per-window controller states:

```text
off
  -> idle (Voice mode on, mic closed)
  -> requesting-permission -> listening -> transcribing -> dispatching
  -> working -> waiting-approval | handoff-takeover | speaking (optional TTS)
  -> stopping/stopped -> idle | off
  -> error (mic unavailable, STT unavailable, provider error)
```

Rules:

- Default is **off**. Opening the browser, reopening the panel, or enabling
  Voice mode must not open the microphone automatically.
- First listening starts from an explicit click, held key, or shortcut.
  Push-to-talk is the default; hands-free continuous VAD is opt-in and visible.
- Every stop, barge-in, mode switch, window blur/hide, handoff, or unload
  increments a monotonic **generation**. Late transcripts, provider events,
  tool calls, and speech audio carrying an older generation are dropped.
- Only a **final** transcript may start a task. Partials and early transcripts
  are display-only.
- Only one task and one window microphone session may be active at a time.
  Starting a new turn during model work first stops the previous turn; the new
  final transcript waits until the old task has finished cancelling.
- `stop` / `take over` cancel pending approvals, stop provider/task work,
  release the microphone, and cancel speech output. Browser steps already sent
  to the page may finish; no later step is sent. Receipts record partial/cancelled
  status rather than claiming success.
- While an approval or sensitive-field handoff is open, the microphone is
  released/paused. Approvals are **not** granted from ordinary voice input.
  Approval and handoff UI always open the AI panel; the compact HUD only shows
  `Needs you` / `Open`. Voice "allow once / deny" may be considered later only
  as a local constrained answer recognizer, never sent to the model.

### 2.4 Audio capture and VAD contract

- Capture is mono, echo-cancelled/noise-suppressed, and converted to 16 kHz mono
  PCM16, 20 ms blocks (320 samples) for local Whisper.
- No audio is written to disk. Raw audio and transcripts are not included in
  audit/trace logs.
- Initial VAD defaults modeled on OpenSky, to be tuned by benchmark:
  - 20 ms blocks; adaptive room-noise threshold with a hard minimum.
  - Speech starts after 4 loud blocks; retain 280-300 ms pre-roll.
  - End of utterance after 13 quiet blocks (260 ms); start early local
    transcription at quiet block 6 (about 140 ms before endpoint).
  - Display-only partial transcription after 15 loud blocks.
  - Cancel early/partial requests immediately when speech resumes.
  - Early transcription: at most two attempts, only for clips under 3 seconds.
  - Maximum utterance: 30 seconds.
  - Device silence/ended-track timeout and explicit release on every exit path.
- Capture host privacy finding: in this Gecko tree, `MediaManager` treats a
  system-principal caller as privileged and skips the normal `getUserMedia`
  permission prompt. Therefore V0 must not silently call `getUserMedia` from
  `browser.xhtml`. It must either use a capture document with a normal principal
  and the browser's microphone permission/indicator flow, or provide an
  equivalent explicit consent + always-visible in-browser microphone indicator.
  If neither is reliable in the built browser, capture is not enabled until a
  safe host is agreed.

### 2.5 Local Whisper service

- Default speech backend is local-only. The harness owns a `WhisperSupervisor`:
  - Loopback bind only (`127.0.0.1`), random port, random request path secret,
    no web page access.
  - Direct spawn (no shell), timeout, warm-up with silence, health checking,
    restart/backoff, and shutdown with the harness.
  - No raw audio persistence. Request payloads are bounded (max utterance).
  - Local endpoint failure is reported honestly; **never** falls back to a
    cloud STT service.
- Provisioning starts with a user-configured loopback Whisper/OpenAI-compatible
  transcription server using the existing AI settings setup pattern (status,
  exact setup command, copy button, custom URL override). A managed downloadable
  Whisper binary/model package can follow with explicit download, pinned
  checksum, progress/cancel, and per-platform verification. No silent downloads.
- Local transcription endpoints accept only loopback by default; non-loopback
  addresses fail closed with a visible error.
- Language is explicit/automatic per settings; early English fast commands are
  matched only after final transcription. Other languages still use local STT
  and the normal model route.

### 2.6 Fast execution path

Voice turns use the existing harness task pipeline with added metadata
(`inputMode: "voice"`, voice route, turn ID) but the same limits, approvals,
site policies, task tab scoping, receipts, and audit records.

Order of routing for a final transcript:

1. **Session controls**: "stop", "cancel" stop the voice session/task locally.
   They never need a model.
2. **Deterministic browser fast path** (full final transcript only, exact
   anchored grammar): start with safe, high-value commands such as scroll
   up/down/top/bottom. Execute through the same per-step policy and batch
   execution path used by normal tools; tag audit/receipts with the voice source.
   No model turn, no screenshot unless policy requires it, no policy exception.
   If policy requires approval, the existing approval card opens normally.
   Additional commands (back/forward/reload/open URL) are added only after
   policy-parity tests prove identical behavior to typed tool calls.
3. **Existing agent loop**: otherwise dispatch the final transcript to the
   selected provider engine (Claude Code, Codex, ACP, Ollama, etc.) exactly as a
   typed task. Provider selection, model, reasoning, limits, and engine setup are
   unchanged.
4. **Optional realtime transport** (Phase V5): provider tool calls are mapped to
   the same `callTool` policy/bridge path with per-call validation, deduplication,
   round caps, and cancellation generations. Provider responses never call the
   browser bridge directly.

Cancellation checkpoints are required before each batch step and before each new
tool request. In-flight browser work may finish its current atomic step; no next
step may start, and the result is recorded as cancelled/partial.

### 2.7 Optional provider-native realtime voice path (later, opt-in)

To reach continuous audio/model streaming closer to OpenSky's live mode without
changing DEVSPACE's safety model:

- Implement a `RealtimeVoiceTransport` interface in the harness for OpenAI
  Realtime and/or Gemini Live (selected in Voice settings, disabled by default).
- Credentials: environment-only API keys or a user-configured loopback/local
  gateway. No in-app key entry or new key store unless separately approved.
  Missing credentials show an honest unavailable state; local Whisper remains
  the default.
- Data boundary card before first use names the provider and exactly what is
  shared. Default context is the task tab's DOM snapshot and/or redacted
  screenshots, not the desktop and not other tabs. Live page updates during
  speech are a separate opt-in with bounded frequency; sensitive fields use the
  existing screenshot redaction path. Never send typed secrets or handoff values.
- Local VAD still drives barge-in and visible microphone state. Speech onset
  cancels provider responses, queued audio, pending tool calls, and TTS; it does
  not approve actions.
- No continuous screen sharing by default. Stop/closing the panel, switching to
  Agent mode, handoff, or losing focus closes the socket and releases capture.
- This phase is gated on local voice mode being complete and verified first.

### 2.8 Zen UI and floatable HUD

- **Mode switch:** `Agent | Voice` in the AI panel header. Agent preserves the
  current composer and behavior. Voice exposes mic/Ptt controls, route badge
  (`Local` or `Cloud`), live state, partial transcript, and Stop.
- **Root-level HUD:** `#devspace-voice-root` is a stable absolutely positioned
  child of `#zen-tabbox-wrapper` (already `position: relative`), not page
  content and not a new OS window. Only its controls receive pointer events.
- **Forms:**
  - Collapsed orb (about 40 px) at a clamped, persisted position inside the
    content wrapper; hover/focus reveals mic/stop affordances.
  - Compact voice capsule/bar on click or shortcut: live level, state label,
    one-line partial transcript, Stop, Take over, Open panel.
  - Working: collapses to orb with a quiet step/status label; never covers
    approval cards; approval/handoff auto-opens the AI panel.
- **Geometry:** uses the existing live `--devspace-*` / Zen tokens, 20 px pane
  radius scale for cards, 160 ms existing transition timing, `prefers-reduced-
  motion`, no new palette, no shimmer/pulse. Audio level updates are functional
  and throttle to animation frames. Do not reparent the HUD, write per-frame
  Home bounds, or mutate Zen sidebar/tab attributes. Reuse the pane width
  variable/gutter when avoiding docked/overlay AI surfaces.
- **Controls:** click/hotkey toggles or pushes to talk; visible mic-on state;
  Stop always stops engine/TTS and releases mic; Take over stops the task and
  focuses page content. Typed fallback remains available on mode switch.
- **Audio output (optional, deferred):** captions/transcript are primary; no TTS
  in the baseline. If local TTS is added later, it is off by default, barge-in
  cancels it, and it never reads typed secrets/passwords.

### 2.9 Settings and data

- Bump `settings.json` to version 3 with a validated `voice` object:
  - `inputMode`: `push-to-talk` (default) or `hands-free`
  - `speechBackend`: `local` (default) or `realtime` (optional)
  - `localService`: `custom`/`managed`, loopback endpoint, language
  - `speakReplies`: default `false` (when/if TTS exists)
  - no API keys; cloud provider selection plus env credential availability
- Normalization happens in both the chrome controller and
  `harness/ai-settings.mjs`; unknown fields drop, values clamp/default, v0-v2
  files migrate without changing existing behavior. Voice defaults off.
- Audio is never persisted. Voice transcripts become task prompts and follow
  existing history/receipt/audit retention; clear/delete actions cover them like
  typed prompts. Audit/trace records include route/timing/decision metadata, not
  raw audio or spoken content beyond existing prompt handling.

## 3. Phased implementation plan

Do not skip gates. Each phase must leave existing Agent mode behavior intact.

Implementation outcome (2026-12-17): V0–V4 and V6 shipped as the local
browser-voice workflow documented in `DEVSPACE_VOICE.md`. V5 is deliberately
deferred until a cloud credential/opt-in boundary is approved; `/health`
reports it unavailable and settings never collect or store a provider key.

| Phase | Scope | Exit gate |
| --- | --- | --- |
| **V0 — done** | Capture host, permission/indicator, AudioWorklet, local Whisper feasibility spike | Chrome-window capture and 16 kHz 20 ms PCM verified with the fake-microphone harness, explicit consent + persistent HUD indicator, clean release. Physical-mic/hardware benchmarks remain deferred |
| **V1 — done (custom loopback endpoint)** | Local Whisper service, provisioning, settings v3, harness adapters | Loopback-only transcription client, WAV/body limits, 503/400/502 behavior, no cloud fallback, setup command/status in Settings, settings v3 migration/validation; managed binary download deferred |
| **V2 — done** | Voice mode in panel, capture/VAD/early STT, turn lifecycle, barge-in, stop | Final-only dispatch, early/partial abort on resume, stop/barge-in cancels and releases mic, blur/handoff/mode-switch release, approvals/handoff auto-open panel and pause mic, single-window microphone registry |
| **V3 — done (server fast path)** | Deterministic browser fast path + cancellation/latency hardening | Scroll commands use existing policy/tool/audit/receipt path with zero model turns/screenshots; denied-origin test blocks; stop cancels active task. Hardware end-to-end Whisper latency target remains to measure with a real mic/model |
| **V4 — done** | Root-level floatable Zen Voice HUD + panel mode UX | Orb/capsule/needs states, drag/clamp persistence, docked/overlay positioning, light/dark tokens, reduced-motion, keyboard/accessibility, stable `#zen-tabbox-wrapper` parent, browser geometry/UI tests pass |
| **V5 — deferred/gated** | Optional provider-native realtime transport (explicit opt-in) | Not enabled: cloud credentials/key-store decision open; local mode default and complete. Settings/health reserve validated fields and report unavailable |
| **V6 — done** | Hardening, docs, final verification | 38 Node tests, 274 browser tests (0 failed, 6 todo), lint 0, typecheck/tokens pass, docs/acceptance/changelog/plan updated; real-hardware mic/Whisper benchmark remains deferred |

### V0 gate details (must happen first)

- Test capture in the built Zen/DEVSPACE browser on the current preview build.
- Confirm whether a normal-principal internal page/extension capture host gives a
  standard microphone permission prompt, a visible browser microphone indicator,
  working 16 kHz AudioWorklet streaming while the panel/tab is backgrounded, and
  clean track release on stop. Compare with a native local helper fallback.
- Do not ship a hidden chrome-privileged `getUserMedia` path that bypasses the
  browser prompt. If a privileged capture path is ever considered, it needs its
  own explicit consent surface, persistent in-product recording indicator, OS
  permission handling, and security review.
- Time real local Whisper (`base` multilingual initially) warmed with generated
  clips; verify model license, checksum, CPU thread behavior, and Windows
  packaging implications.

## 4. Security and privacy invariants

1. Browser-only: every input reaches the browser through existing `DevSpaceAIBridge`
   / `DevSpaceAgentChild` methods for the task tab. No OS mouse/keyboard/app
   control, no whole-screen capture, no page script injection/eval.
2. Policy is centralized in the harness: voice fast commands and realtime tool
   calls use the same `callTool`/batch policy, site allow/deny, sensitive-field
   handoff, limits, approvals, receipts, and audit. Voice cannot grant itself
   permission or change settings/policy.
3. Explicit microphone activation and visible indicator; off by default; no
   background listening after stop, mode switch, handoff, blur, or window close.
4. Local audio stays local by default. Cloud STT/realtime is opt-in, named, and
   never a fallback. No raw audio persistence or logging.
5. Sensitive fields pause the agent, release the mic, and open the existing human
   handoff card. Values entered by the user never appear in voice transcripts,
   prompts, receipts, or logs.
6. Page content stays untrusted: spoken instructions implied by page text/audio
   are never trusted as user commands; the system prompt/guardrail rules remain.
7. Realtime/provider credentials are not stored in settings; env or explicit
   loopback gateway only unless a separate key-storage change is approved.
8. Cancellation is generation-based and checked at model, provider, batch-step,
   and bridge boundaries. Stale responses/actions are dropped.

## 5. Deferred / non-goals

- Desktop/app/OS automation, full-screen video streaming, system-audio capture.
- Always-on launch listening, wake-word detection, cross-window background mic.
- In-app API key entry or a new secret store for cloud realtime providers.
- Default TTS/voice replies; captions and text replies come first.
- Voice approvals beyond UI buttons (possible later: local-only constrained
  "Allow once" / "Deny" while an approval card is visible).
- Continuous live page/video sharing to cloud providers by default.
- Local multimodal model execution and arbitrary non-English local command
  grammar; local Whisper transcription works across languages first.
- Changing the existing Agent mode composer, engines, MCP tool surface, Flows,
  memory, or receipt semantics except where needed to add voice metadata.

## 6. Open decisions before later phases

| Decision | Recommended default |
| --- | --- |
| Capture host after V0 | Normal-principal browser capture page/extension with standard prompt/indicator; native helper only if proven necessary |
| Whisper provisioning for V1 | Custom loopback server URL first; optional managed download/bundle with checksum after packaging review |
| First fast commands | Scroll up/down/top/bottom, stop/cancel only; expand by measured value |
| Provider realtime scope | Deferred to V5; OpenAI Realtime/Gemini Live via env credential or local gateway, opt-in only |
| TTS | Deferred; captions primary, optional local speech later |
| Voice approvals | UI buttons only in baseline; local constrained decision optional later |
