# DEVSPACE Voice Browser Agent

**Status:** Local online workflow implemented and verified (2026-12-17)
**Scope:** Browser-only voice control through the existing DEVSPACE harness and
policy broker. No desktop, OS, app, or full-window control.

## Two modes

| Mode | Use |
| --- | --- |
| **Agent** | Existing promptable browser agent. Composer, engines, tools, approvals, Flows, receipts, and memory are unchanged. |
| **Voice** | Press-to-talk or hands-free speech turns, local Whisper transcription, root-level floating HUD, and browser commands executed through the same task/policy path. |

Switch modes with the `Agent | Voice` buttons under the AI context strip.
Voice mode persists in settings and defaults off on fresh profiles. Switching
back to Agent stops an active voice session, releases the microphone, and stops
an active voice task. Text input remains available in Voice mode as a fallback.

## Using Voice mode

1. Open the AI panel (`Ctrl+Shift+A`, Home `AI`, or the Zen sidebar sparkles).
2. Open **Menu → AI settings → Voice browser agent**.
3. Start a local Whisper-compatible server on loopback, for example:
   `whisper-server --host 127.0.0.1 --port 8178 --model ggml-base.bin`.
4. Enter `http://127.0.0.1:8178` (or an OpenAI-compatible transcription endpoint
   ending in `/v1/audio/transcriptions`), choose push-to-talk or hands-free,
   optionally set a language code, check **Allow microphone capture when I start
   listening**, and press **Save**. `DEVSPACE_WHISPER_ENDPOINT` can supply the
   endpoint when no settings endpoint is saved. Only loopback URLs are accepted.
5. Switch to **Voice**, then press **Listen**, the floating orb, or
   `Ctrl+Shift+Space`. In push-to-talk, hold the shortcut while speaking and
   release to transcribe; in hands-free, the shortcut toggles listening and the
   microphone stays available for barge-in between turns.
6. Speak. Partial text is display-only. The final transcript starts the task;
   `stop`/`cancel` are local session commands and never start a model task.

The **Stop** button in the HUD/panel stops the task and releases the microphone.
`Take over` stops the agent and releases the microphone. Approvals and
sensitive-field handoffs automatically open the AI panel and pause/release the
microphone; approvals are never granted by ordinary voice input. Closing the
window, hiding it, losing focus, switching to Agent mode, or handoff also
releases the microphone. Only one browser window can hold the active microphone
claim at a time.

## Local Whisper contract

- The harness exposes `POST /voice/transcribe` on its existing token-protected
  loopback server. It accepts bounded mono 16-bit PCM WAV audio (80 ms to 31 s,
  maximum 1.1 MB body), validates the WAV, and posts multipart audio to the
  configured loopback Whisper endpoint. Raw audio and transcripts are not
  written to logs or disk.
- `/inference` (whisper.cpp server) is the default target; an endpoint ending in
  `/v1/audio/transcriptions` is sent `model=whisper-1` and the optional language.
- Missing configuration returns `503 voice_not_configured`; invalid audio
  returns `400 voice_audio_invalid`; service failures return `502` and never
  fall back to a cloud service. The health payload reports the configured
  backend, endpoint source, and whether it is ready.
- The browser captures with an `AudioWorkletProcessor` (or a ScriptProcessor
  fallback when the worklet is unavailable) at 16 kHz mono PCM16 in 20 ms blocks.
  No system/tab audio is captured.

## Voice activity and turn flow

- Initial VAD defaults modeled on OpenSky: adaptive noise floor, 4 loud blocks
  to start, 280 ms pre-roll, 15 loud blocks between display-only partials,
  early transcription at quiet block 6 of 13 (about 140 ms before endpoint),
  at most two early attempts for clips up to 3 seconds, and a 30-second maximum
  utterance. Resumed speech aborts early/partial work.
- Only a final transcript dispatches. Push-to-talk release flushes the clip.
  Hands-free listening resets for the next utterance and remains active while a
  task runs so speech onset can barge in.
- Barge-in calls `/stop` on the active task, invalidates stale callbacks with a
  generation counter, clears partial/early work, and waits for the previous task
  to settle before a new final transcript starts.
- Fast local browser commands are exact, anchored final transcripts: `scroll
  down`, `scroll up`, `page down`, `page up` (plus "a bit"/"a little"/"one
  screen" scroll variants). They call the same `browser_scroll` tool, live site
  policy, audit, and receipt path as typed tools, with no model turn or
  screenshot. Denied sites and policy failures behave identically. `stop`,
  `cancel`, `never mind`, `stop listening`, and `cancel that` stop the voice
  session locally.

## Harness and settings

- `POST /voice/turn` requires `inputMode: "voice"` and runs through `startTask`:
  it records a normal task/receipt, supports the same limits, policies,
  approvals, handoff, site scoping, and task tab as text tasks, and marks
  history/audit with `inputMode: "voice"` and route `"local"`. Fast commands use
  engine `voice-local`; all other transcripts dispatch to the selected provider
  engine unchanged.
- `settings.json` is version 3. The validated `voice` object stores `mode`,
  `inputMode`, `speechBackend`, `localEndpoint`, `language`, `consent`, and
  `hudPosition` (normalized 0–1), plus reserved validated fields
  `realtimeProvider`, `realtimeModel`, and `livePageUpdates`. Unsafe endpoints,
  non-loopback URLs, unknown modes/languages, invalid positions, and malformed
  values are dropped/defaulted by both the browser and the harness.
- Cloud realtime speech transport is not enabled in this build. The settings
  contract and health payload reserve the fields and report cloud realtime as
  unavailable; local Whisper remains the only active speech path. No provider
  API keys are requested or stored.

## UI

- The mode switch, voice status row, and Voice settings section use existing
  `--devspace-*`/Zen theme aliases and live light/dark inheritance.
- `#devspace-voice-root` is a stable absolute child of `#zen-tabbox-wrapper`;
  it never reparents, moves the page, or mutates Zen sidebar/tab state. The
  voice root joins the same token alias block as Home and the AI host.
- The HUD renders as a 44 px orb when idle, a compact listening/working/error
  capsule with real audio-level bars and partial text, and a `Needs you` capsule
  for approvals/handoffs. Only its controls receive pointer events. It sits
  bottom-right of the viewport when AI is closed or docked and bottom-left when
  the AI panel is an overlay, avoiding the docked/overlay AI surface.
- Dragging the HUD clamps to the wrapper, persists normalized coordinates in
  `voice.hudPosition`, and re-clamps on window/layout changes. Audio bars update
  through one animation frame; reduced motion disables HUD transitions.
- Controls expose explicit accessible names and titles. The HUD is the always
  visible microphone indicator while capture is active; there is no silent
  background listening.

## Files

- `src/zen/devspace/ai/voice/DevSpaceVoiceController.sys.mjs`: session state
  machine, generations, barge-in, transcript dispatch, single-window registry
  claim, window UI callbacks.
- `src/zen/devspace/ai/voice/DevSpaceVoiceCapture.sys.mjs`: Web Audio capture,
  AudioWorklet/resampler or ScriptProcessor fallback, device lifecycle.
- `src/zen/devspace/ai/voice/DevSpaceVoiceHud.sys.mjs`: orb/capsule UI, drag,
  clamp, persisted position, level rendering.
- `src/zen/devspace/ai/voice/DevSpaceVoiceRegistry.sys.mjs`: one active
  microphone owner across browser windows.
- `src/zen/devspace/ai/voice/voice-utils.mjs`: cross-realm-safe PCM/WAV helpers,
  transcript cleanup, VAD, and resampler.
- `src/zen/devspace/ai/voice/voice-worklet.js`: 16 kHz 20 ms PCM worklet.
- `src/zen/devspace/ai/harness/voice-service.mjs`: loopback endpoint validation
  and local Whisper transcription client.
- `src/zen/devspace/ai/harness/voice-commands.mjs`: exact browser command router.
- `src/zen/devspace/ai/harness/server.mjs`: voice routes, health/policy
  metadata, voice task metadata, and fast task execution.
- `src/zen/devspace/ai/DevSpaceAIController.sys.mjs`,
  `DevSpaceAIPanel.sys.mjs`, `DevSpaceAIHarness.sys.mjs`,
  `DevSpaceWindow.sys.mjs`, and `devspace.css`: mode switch, settings, panel
  state, harness raw request helper, HUD host, and styling.
- `tests/devspace/devspace_voice.test.mjs`: VAD, WAV, resampler, command,
  service, route, policy, and fast-turn tests.
- `src/zen/tests/devspace/browser_devspace_store.js`: mode/HUD/settings,
  controller final-only/barge-in/stop tests, and fake-microphone capture path.

## Verification

- `npm run test:devspace`: 38/38 passed (includes 7 new voice tests).
- `mach mochitest --headless zen/tests/devspace`: 274 passed, 0 failed, 6 todo.
- `mach lint -l eslint -l stylelint zen/devspace zen/tests/devspace`: 0 errors,
  0 warnings.
- `npm run typecheck`: passed.
- `npm run tokens -- --check`: passed.
- Browser tests prove the fake-microphone capture path produces 640-byte/20 ms
  16 kHz PCM blocks through the worklet/fallback and releases it on stop;
  controller tests prove partials never dispatch, final speech does, hands-free
  barge-in interrupts, streamed scroll is policy-checked, and a denied origin
  blocks the fast command. Built-preview DOM smoke confirmed the HUD orb at the
  viewport bottom-right, 20 px pane/HUD radii, modebar/settings, and Agent-mode
  teardown. Full evidence: `tests/devspace/benchmark/reports/voice-verification.md`.
- Capture uses an explicit in-product consent checkbox and an always-visible HUD
  indicator because Gecko treats system-principal `getUserMedia` as privileged
  and skips the normal content permission prompt. This is documented as a
  deliberate consent boundary in `DEVSPACE_SECURITY.md`.

## Deferred

- Provider-native OpenAI Realtime/Gemini Live WebSocket transport and its
  explicit data-boundary opt-in UI; local Whisper is the only active backend.
- Managed Whisper binary/model download/bundling; users configure a loopback
  server URL with the shown command for now.
- Optional spoken replies (TTS) and local voice approval answers; captions and
  button approvals are the baseline.
- Physical-microphone and specific-hardware end-to-end latency benchmarks. The
  automated suite validates the protocol/state path and the fast-turn route;
  the 500 ms end-of-speech target remains a measurement to run with a real
  microphone and warmed Whisper model on target hardware.
