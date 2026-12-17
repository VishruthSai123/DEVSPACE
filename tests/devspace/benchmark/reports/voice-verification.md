# DEVSPACE Voice Browser Agent Verification

Captured 2026-12-17 on the local Windows preview build.

## Automated

```text
npm run test:devspace                     38/38 passed
npm run typecheck                         passed
npm run tokens -- --check                 passed
mach lint -l eslint -l stylelint zen/devspace zen/tests/devspace
                                          0 errors, 0 warnings
mach mochitest --headless zen/tests/devspace
                                          274 passed, 0 failed, 6 todo
                                          Ran 281 checks (280 subtests, 1 tests) - OK
```

New Node coverage in `tests/devspace/devspace_voice.test.mjs`:

- 20 ms VAD: 4 loud blocks start speech, 15 loud blocks emit a display-only
  partial, early transcription emits at quiet block 6 of 13, resumed speech
  emits `speech_resume` and cancels early work, 13 quiet blocks emit one final;
  push-to-talk flush ends an active clip.
- PCM16 WAV encoding/validation, cross-realm-safe buffer handling, 16 kHz WAV
  metadata, transcript cleanup, stop commands, and 32 kHz → 16 kHz 20 ms
  resampler.
- Exact final-transcript scroll routing; ambiguous sentences do not match.
- Loopback-only endpoint validation, missing-configuration errors, invalid WAV
  rejection, multipart whisper.cpp `/inference`, OpenAI-compatible
  `/v1/audio/transcriptions`, and no cloud fallback.
- Harness `/voice/transcribe` missing config (503) and successful fake-Whisper
  transcription; `/voice/turn` rejects text mode, runs `scroll down` through
  `browser_scroll` with zero model turns/screenshots, audits `source:
  voice_local`, records voice task history, does not call a provider, and blocks
  scroll on a denied origin.

New browser coverage in `zen/tests/devspace/browser_devspace_store.js`:

- `Agent | Voice` modebar, route label, mode persistence, schema version 3
  `settings.json` write, voice settings fields/setup command, HUD root parent
  `#zen-tabbox-wrapper`, HUD hidden in Agent mode, orb/capsule visibility,
  corners, clamped positioning, explicit consent gate (no microphone without
  consent), and unchanged Zen sidebar/empty-tab state.
- Controller states with a fake capture source: partial transcripts never
  dispatch; push-to-talk release dispatches once; hands-free speech starts
  capture; 15 loud blocks request a partial display; resumed speech aborts;
  final transcript dispatches; active task moves to working; new speech onset
  calls barge-in, returns to listening, and does not dispatch partial speech;
  HUD Open callback; local `stop` stops the task and releases capture.
- Real browser chrome capture path with `media.navigator.streams.fake` and
  explicit fake permission: APIs present, fake stream acquires, capture starts,
  worklet/fallback emits 640-byte 16 kHz 20 ms PCM16 blocks with finite levels,
  and stop releases the microphone with no processing errors.

## Built-preview smoke

Fresh temporary profile, local `dist/bin/devspace.exe` with Marionette system
access, 1485×893 preview window. The script switched modes through the actual
mode buttons and read the live chrome DOM:

```text
before: ready=true, HUD root exists=true, parent=zen-tabbox-wrapper,
        hidden=true, mode=agent, state=off
voice:  mode=voice, state=idle, rootHidden=false,
        parent=zen-tabbox-wrapper, hudView=orb, hudState=idle,
        hud rect=[1045,819..1089,865], wrapper rect=[186,9..1477,885],
        hudInsideRoot=true, hud corner radii=20px all four,
        AI host parent=zen-tabbox-wrapper, AI host radii=20px all four,
        modebar visible=true, route=Local speech,
        voice status visible=true, voice settings/endpoint/consent mounted=true,
        detail=Local Whisper / Not configured / local setup command
after Agent: mode=agent, state=agent, rootHidden=true,
        sidebar/empty-tab state unchanged
```

The smoke used the UI's actual mode buttons and settings view; it did not open a
physical microphone or store any provider key.

## Limitations / pending measurements

- Microphone capture is verified against the browser's fake-media device in
  headless mochitest and the built-app HUD smoke did not request a physical
  microphone. No physical microphone audio was recorded.
- Whisper protocol/integration is verified against a loopback test server. No
  Whisper binary/model was installed in this environment, so the ≤500 ms warm
  end-of-speech-to-scroll hardware target was not measured here.
- Cloud realtime speech is unavailable/gated in this build; no cloud credential
  was used and no socket relay is implemented.
