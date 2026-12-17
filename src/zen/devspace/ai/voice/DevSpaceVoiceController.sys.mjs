/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

import { DevSpaceVoiceCapture } from "resource:///modules/zen/devspace/ai/voice/DevSpaceVoiceCapture.sys.mjs";
import { DevSpaceVoiceHud } from "resource:///modules/zen/devspace/ai/voice/DevSpaceVoiceHud.sys.mjs";
import { voiceRegistry } from "resource:///modules/zen/devspace/ai/voice/DevSpaceVoiceRegistry.sys.mjs";
import {
  VoiceActivityDetector,
  cleanTranscript,
  isVoiceStopCommand,
  pcmToWav,
} from "resource:///modules/zen/devspace/ai/voice/voice-utils.mjs";

const DEFAULT_VOICE_SETTINGS = Object.freeze({
  mode: "agent",
  inputMode: "push-to-talk",
  speechBackend: "local",
  localEndpoint: "",
  language: "auto",
  consent: false,
  realtimeProvider: "off",
  realtimeModel: "",
  livePageUpdates: false,
  hudPosition: null,
});

const DEFAULT_STATUS = Object.freeze({
  idle: "Ready",
  requesting: "Starting microphone…",
  listening: "Listening…",
  transcribing: "Transcribing…",
  dispatching: "Starting…",
  working: "Working…",
  waiting: "Needs approval",
  handoff: "Needs you",
  error: "Voice needs attention",
  off: "Voice off",
});

export class DevSpaceVoiceController {
  #window;
  #callbacks;
  #captureFactory;
  #rootElement = null;
  #hud = null;
  #capture = null;
  #detector = null;
  #settings = { ...DEFAULT_VOICE_SETTINGS };
  #speechStatus = null;
  #mode = "agent";
  #state = "off";
  #statusText = "";
  #error = "";
  #partial = "";
  #route = "local";
  #captureActive = false;
  #activeTask = false;
  #starting = null;
  #utteranceGeneration = 0;
  #earlyAttempts = 0;
  #partialController = null;
  #finalController = null;
  #early = null;
  #pttHeld = false;
  #startToken = 0;
  #releaseMicClaim = null;
  #destroyed = false;
  #windowListeners = [];

  constructor(window, callbacks = {}, options = {}) {
    this.#window = window;
    this.#callbacks = callbacks;
    this.#captureFactory =
      options.captureFactory ||
      ((targetWindow, captureCallbacks) =>
        new DevSpaceVoiceCapture(targetWindow, captureCallbacks));
    this.#rootElement = options.root || null;
  }

  init() {
    if (this.#destroyed) {
      return;
    }
    const initial = this.#callbacks.getSettings?.() || {};
    this.#settings = { ...DEFAULT_VOICE_SETTINGS, ...initial };
    this.#mode = this.#settings.mode === "voice" ? "voice" : "agent";
    this.#state = this.#mode === "voice" ? "idle" : "off";
    const root =
      this.#rootElement ||
      this.#window.document.getElementById("devspace-voice-root");
    this.#hud = new DevSpaceVoiceHud(this.#window, root, {
      onToggle: () => this.toggleListening(),
      onOpen: () => this.#callbacks.onOpenPanel?.(),
      onStop: () => this.stopAll({ reason: "hud-stop" }),
      onPositionChange: position =>
        this.#callbacks.onPositionChange?.(position),
    });
    this.#hud.mount();
    this.#hud.setPosition(this.#settings.hudPosition || null);
    this.#hud.setState(this.snapshot);
    this.#hud.setVisible(this.#mode === "voice");
    this.#bindWindow();
  }

  #bindWindow() {
    const listen = (target, type, handler, options) => {
      target.addEventListener(type, handler, options);
      this.#windowListeners.push(() =>
        target.removeEventListener(type, handler, options)
      );
    };
    listen(this.#window, "blur", () => this.#onWindowBlur());
    listen(this.#window, "pagehide", () => this.#onUnload());
    listen(this.#window, "beforeunload", () => this.#onUnload());
    listen(this.#window, "keydown", event => this.#onKeyDown(event), true);
    listen(this.#window, "keyup", event => this.#onKeyUp(event), true);
  }

  get mode() {
    return this.#mode;
  }

  get state() {
    return this.#state;
  }

  get listening() {
    return this.#captureActive;
  }

  get snapshot() {
    return {
      mode: this.#mode,
      state: this.#state,
      statusText: this.#statusText || DEFAULT_STATUS[this.#state] || "Voice",
      inputMode: this.#settings.inputMode,
      listening: this.#captureActive,
      activeTask: this.#activeTask,
      partial: this.#partial,
      error: this.#error,
      route: this.#route,
      consent: !!this.#settings.consent,
      speech: this.#speechStatus,
    };
  }

  #publish() {
    if (this.#destroyed) {
      return;
    }
    const snapshot = this.snapshot;
    this.#hud?.setState(snapshot);
    this.#callbacks.onStateChange?.(snapshot);
  }

  #setState(state, statusText = null) {
    this.#state = state;
    this.#statusText = statusText ?? DEFAULT_STATUS[state] ?? "";
    this.#publish();
  }

  setSpeechStatus(status) {
    this.#speechStatus = status || null;
    this.#publish();
  }

  setSettings(voiceSettings = {}) {
    const next = { ...DEFAULT_VOICE_SETTINGS, ...(voiceSettings || {}) };
    const previousMode = this.#mode;
    this.#settings = next;
    const nextMode = next.mode === "voice" ? "voice" : "agent";
    if (nextMode !== previousMode) {
      this.#mode = nextMode;
      if (nextMode === "voice") {
        this.#state = this.#captureActive ? "listening" : "idle";
        this.#statusText = DEFAULT_STATUS[this.#state];
        this.#error = "";
        this.#partial = "";
        this.#hud?.setVisible(true);
        this.#publish();
      } else {
        void this.#deactivate();
      }
    }
    this.#hud?.setPosition(next.hudPosition || null);
    this.#hud?.setVisible(this.#mode === "voice");
    this.#publish();
  }

  async layoutChanged() {
    this.#hud?.layoutChanged();
  }

  async #deactivate() {
    this.#startToken++;
    this.#starting = null;
    this.#utteranceGeneration++;
    this.#abortPending();
    this.#detector?.reset();
    this.#partial = "";
    this.#error = "";
    this.#statusText = DEFAULT_STATUS.off;
    this.#state = "off";
    await this.#stopCaptureOnly();
    const wasActive = this.#activeTask;
    this.#activeTask = false;
    this.#hud?.setVisible(false);
    this.#hud?.setLevel(0);
    this.#publish();
    if (wasActive) {
      void Promise.resolve(this.#callbacks.onStopTask?.()).catch(() => {});
    }
  }

  #abortPending({ early = true, partial = true, final = true } = {}) {
    if (partial && this.#partialController) {
      this.#partialController.abort();
      this.#partialController = null;
    }
    if (final && this.#finalController) {
      this.#finalController.abort();
      this.#finalController = null;
    }
    if (early && this.#early) {
      this.#early.controller.abort();
      this.#early = null;
    }
  }

  #captureCallbacks() {
    return {
      onChunk: buffer => this.#handleChunk(buffer),
      onLevel: level => {
        if (this.#captureActive) {
          this.#hud?.setLevel(level);
        }
      },
      onEnded: () => this.#handleCaptureEnded(),
      onError: error => this.#handleCaptureError(error),
    };
  }

  async startListening() {
    if (this.#mode !== "voice" || this.#destroyed) {
      return false;
    }
    if (this.#captureActive) {
      return true;
    }
    if (this.#starting) {
      return this.#starting;
    }
    if (!this.#settings.consent) {
      this.#callbacks.onConsentRequired?.();
      return false;
    }
    const token = ++this.#startToken;
    this.#starting = (async () => {
      try {
        await this.#callbacks.prepareSpeech?.();
        if (
          token !== this.#startToken ||
          this.#mode !== "voice" ||
          this.#destroyed
        ) {
          return false;
        }
        const generation = ++this.#utteranceGeneration;
        this.#error = "";
        this.#partial = "";
        this.#earlyAttempts = 0;
        this.#abortPending();
        this.#releaseMicClaim?.();
        this.#releaseMicClaim = voiceRegistry.claim(this, () =>
          this.#onMicRevoked()
        );
        this.#detector = new VoiceActivityDetector();
        this.#state = "requesting";
        this.#statusText = DEFAULT_STATUS.requesting;
        this.#publish();
        const capture = this.#captureFactory(
          this.#window,
          this.#captureCallbacks()
        );
        this.#capture = capture;
        await capture.start();
        if (
          token !== this.#startToken ||
          this.#destroyed ||
          this.#mode !== "voice" ||
          generation !== this.#utteranceGeneration ||
          this.#capture !== capture
        ) {
          await capture.stop().catch(() => {});
          if (this.#capture === capture) {
            this.#capture = null;
          }
          return false;
        }
        this.#captureActive = true;
        this.#state = "listening";
        this.#statusText = DEFAULT_STATUS.listening;
        this.#publish();
        return true;
      } catch (error) {
        if (token !== this.#startToken) {
          return false;
        }
        this.#capture = null;
        this.#captureActive = false;
        this.#fail(error);
        return false;
      } finally {
        this.#starting = null;
      }
    })();
    return this.#starting;
  }

  async #stopCaptureOnly() {
    const capture = this.#capture;
    this.#capture = null;
    this.#captureActive = false;
    this.#releaseMicClaim?.();
    this.#releaseMicClaim = null;
    this.#hud?.setLevel(0);
    if (capture) {
      await capture.stop().catch(() => {});
    }
  }

  #onMicRevoked() {
    this.#releaseMicClaim = null;
    const hadTask = this.#activeTask;
    this.pauseForSafety();
    if (this.#mode === "voice") {
      this.#setState(
        hadTask ? "working" : "idle",
        hadTask ? "Working…" : "Ready"
      );
    }
  }

  async stopListening({ finalize = true } = {}) {
    if (!this.#captureActive && !this.#capture) {
      if (this.#state === "requesting") {
        this.#startToken++;
        this.#utteranceGeneration++;
        this.#abortPending();
        this.#setState(this.#activeTask ? "working" : "idle");
      }
      return false;
    }
    if (this.#state === "requesting") {
      this.#startToken++;
      this.#utteranceGeneration++;
      this.#starting = null;
      await this.#stopCaptureOnly();
      this.#setState(this.#activeTask ? "working" : "idle");
      return true;
    }
    const generation = this.#utteranceGeneration;
    const pending = finalize ? this.#detector?.flush() : null;
    if (!finalize) {
      this.#utteranceGeneration++;
      this.#abortPending();
      this.#detector?.reset();
      this.#partial = "";
    }
    await this.#stopCaptureOnly();
    if (pending && generation === this.#utteranceGeneration) {
      void this.#handleFinal(pending, generation);
    } else if (generation === this.#utteranceGeneration) {
      this.#setState(this.#activeTask ? "working" : "idle");
    }
    return true;
  }

  async toggleListening() {
    if (this.#mode !== "voice") {
      return false;
    }
    if (this.#captureActive || this.#state === "requesting") {
      return this.stopListening({ finalize: true });
    }
    if (["transcribing", "dispatching"].includes(this.#state)) {
      return false;
    }
    return this.startListening();
  }

  async stopAll({ reason = "stop" } = {}) {
    this.#startToken++;
    this.#utteranceGeneration++;
    this.#abortPending();
    this.#detector?.reset();
    this.#partial = "";
    this.#error = "";
    this.#pttHeld = false;
    this.#starting = null;
    await this.#stopCaptureOnly();
    const wasActive = this.#activeTask;
    this.#activeTask = false;
    this.#state = this.#mode === "voice" ? "idle" : "off";
    this.#statusText =
      reason === "voice-stop" ? "Stopped" : DEFAULT_STATUS[this.#state];
    this.#hud?.setLevel(0);
    this.#publish();
    if (wasActive || this.#callbacks.isTaskActive?.()) {
      try {
        await this.#callbacks.onStopTask?.();
      } catch {}
    }
  }

  pauseForSafety() {
    this.#startToken++;
    this.#utteranceGeneration++;
    this.#abortPending();
    this.#detector?.reset();
    this.#partial = "";
    this.#pttHeld = false;
    this.#starting = null;
    if (this.#captureActive || this.#capture) {
      void this.#stopCaptureOnly();
    }
  }

  notifyTaskStatus(kind, detail = "") {
    if (kind === "working") {
      this.#activeTask = true;
      if (this.#mode === "voice") {
        this.#partial = "";
        this.#setState("working", "Working…");
      }
      return;
    }
    if (kind === "waiting" || kind === "handoff") {
      this.#activeTask = true;
      this.pauseForSafety();
      if (this.#mode === "voice") {
        this.#setState(
          kind,
          kind === "waiting" ? "Needs approval" : "Needs you"
        );
      }
      return;
    }
    if (kind === "error") {
      this.#activeTask = false;
      this.#error = "";
      if (this.#mode === "voice") {
        if (this.#captureActive) {
          this.#setState("listening", "Listening…");
        } else {
          this.#setState("idle", detail || "Needs attention");
        }
      }
      return;
    }
    if (kind === "done" || kind === "idle") {
      this.#activeTask = false;
      this.#partial = "";
      if (this.#mode === "voice") {
        if (this.#captureActive) {
          this.#setState("listening", "Listening…");
        } else {
          this.#setState("idle", "Ready");
        }
      }
    }
  }

  #handleChunk(buffer) {
    if (!this.#captureActive || !this.#detector) {
      return;
    }
    let events;
    try {
      events = this.#detector.push(buffer);
    } catch {
      return;
    }
    for (const event of events) {
      if (event.type === "speech_start") {
        this.#onSpeechStart();
      } else if (event.type === "speech_resume") {
        this.#onSpeechResume();
      } else if (event.type === "partial") {
        void this.#requestPartial(event, this.#utteranceGeneration);
      } else if (event.type === "early") {
        void this.#requestEarly(event, this.#utteranceGeneration);
      } else if (event.type === "final") {
        void this.#handleFinal(event, this.#utteranceGeneration);
      }
    }
  }

  #onSpeechStart() {
    const wasTaskActive = this.#activeTask;
    this.#utteranceGeneration++;
    this.#abortPending();
    this.#partial = "";
    this.#earlyAttempts = 0;
    this.#error = "";
    if (wasTaskActive) {
      this.#activeTask = false;
      void Promise.resolve(this.#callbacks.onInterruptTask?.()).catch(() => {});
    }
    this.#setState("listening", DEFAULT_STATUS.listening);
  }

  #onSpeechResume() {
    this.#abortPending({ early: true, partial: true, final: false });
    this.#partial = "";
    if (this.#captureActive) {
      this.#setState("listening", DEFAULT_STATUS.listening);
    }
  }

  async #requestPartial(event, generation) {
    if (
      generation !== this.#utteranceGeneration ||
      this.#partialController ||
      !this.#captureActive
    ) {
      return;
    }
    const controller = new AbortController();
    this.#partialController = controller;
    try {
      const data = await this.#callbacks.transcribeAudio?.(
        pcmToWav(event.pcm),
        {
          signal: controller.signal,
          language: this.#settings.language,
        }
      );
      if (
        generation !== this.#utteranceGeneration ||
        this.#partialController !== controller
      ) {
        return;
      }
      const text = cleanTranscript(data?.text || "");
      if (text && this.#state === "listening") {
        this.#partial = text;
        this.#publish();
      }
    } catch {
      // Partial transcripts are display-only; final transcription retries.
    } finally {
      if (this.#partialController === controller) {
        this.#partialController = null;
      }
    }
  }

  async #requestEarly(event, generation) {
    if (
      generation !== this.#utteranceGeneration ||
      this.#early ||
      this.#earlyAttempts >= 2
    ) {
      return;
    }
    if (event.pcm.length > 150 * 320) {
      return;
    }
    this.#earlyAttempts++;
    const controller = new AbortController();
    const promise = Promise.resolve(
      this.#callbacks.transcribeAudio?.(pcmToWav(event.pcm), {
        signal: controller.signal,
        language: this.#settings.language,
      })
    )
      .then(data => cleanTranscript(data?.text || ""))
      .catch(() => "");
    const early = { generation, controller, promise };
    this.#early = early;
    const text = await promise;
    if (
      this.#early === early &&
      text &&
      generation === this.#utteranceGeneration
    ) {
      this.#partial = text;
      this.#publish();
    }
  }

  async #takeEarly(generation) {
    const pending = this.#early;
    this.#early = null;
    if (!pending || pending.generation !== generation) {
      return "";
    }
    let timer = 0;
    try {
      const timeout = new Promise(resolve => {
        timer = this.#window.setTimeout(() => resolve(""), 3500);
      });
      const text = await Promise.race([pending.promise, timeout]);
      if (text) {
        return text;
      }
    } catch {
      // Fall through to a fresh final transcription.
    } finally {
      if (timer) {
        this.#window.clearTimeout(timer);
      }
    }
    if (!pending.controller.signal.aborted) {
      pending.controller.abort();
    }
    return "";
  }

  async #handleFinal(event, generation) {
    if (generation !== this.#utteranceGeneration) {
      return;
    }
    if (this.#settings.inputMode !== "hands-free") {
      await this.#stopCaptureOnly();
    }
    if (generation !== this.#utteranceGeneration) {
      return;
    }
    if (this.#partialController) {
      this.#partialController.abort();
      this.#partialController = null;
    }
    this.#setState("transcribing", DEFAULT_STATUS.transcribing);
    let text = await this.#takeEarly(generation);
    if (generation !== this.#utteranceGeneration) {
      return;
    }
    if (!text) {
      const controller = new AbortController();
      this.#finalController = controller;
      try {
        const data = await this.#callbacks.transcribeAudio?.(
          pcmToWav(event.pcm),
          {
            signal: controller.signal,
            language: this.#settings.language,
          }
        );
        if (
          generation !== this.#utteranceGeneration ||
          this.#finalController !== controller
        ) {
          return;
        }
        text = cleanTranscript(data?.text || "");
      } catch (error) {
        if (generation !== this.#utteranceGeneration) {
          return;
        }
        this.#fail(error);
        return;
      } finally {
        if (this.#finalController === controller) {
          this.#finalController = null;
        }
      }
    }
    if (generation !== this.#utteranceGeneration) {
      return;
    }
    this.#partial = "";
    await this.submitTranscript(text, { generation });
  }

  async submitTranscript(
    text,
    { generation = this.#utteranceGeneration } = {}
  ) {
    if (this.#mode !== "voice") {
      return false;
    }
    const transcript = cleanTranscript(text);
    if (!transcript) {
      this.#fail(new Error("Didn't catch that. Try again."));
      return false;
    }
    if (isVoiceStopCommand(transcript)) {
      await this.stopAll({ reason: "voice-stop" });
      return true;
    }
    this.#error = "";
    this.#partial = transcript;
    this.#state = "dispatching";
    this.#statusText = "Starting…";
    this.#publish();
    try {
      await this.#callbacks.onTranscript?.(transcript, {
        mode: "voice",
        route: this.#route,
        inputMode: this.#settings.inputMode,
        turnId: `voice-${Date.now()}-${generation}`,
      });
    } catch (error) {
      if (generation === this.#utteranceGeneration) {
        this.#fail(error);
      }
      return false;
    }
    if (generation !== this.#utteranceGeneration) {
      return false;
    }
    if (this.#callbacks.isTaskActive?.() === false) {
      this.#activeTask = false;
      this.#partial = "";
      if (this.#mode === "voice") {
        this.#setState(this.#captureActive ? "listening" : "idle");
      }
      return true;
    }
    this.#activeTask = true;
    this.#partial = "";
    this.#setState("working", "Working…");
    return true;
  }

  #handleCaptureEnded() {
    if (!this.#captureActive && !this.#capture) {
      return;
    }
    this.#capture = null;
    this.#captureActive = false;
    this.#hud?.setLevel(0);
    this.#utteranceGeneration++;
    this.#abortPending();
    this.#detector?.reset();
    this.#partial = "";
    if (this.#activeTask) {
      this.#setState("working", "Working…");
    } else {
      this.#fail(new Error("The microphone disconnected."));
    }
  }

  #handleCaptureError(error) {
    if (!this.#captureActive) {
      return;
    }
    void this.#stopCaptureOnly();
    if (this.#activeTask) {
      this.#setState("working", "Working…");
    } else {
      this.#fail(error);
    }
  }

  #fail(error) {
    const raw = error?.message || String(error);
    let message = raw;
    if (error?.name === "NotAllowedError") {
      message =
        "Microphone permission was denied or is blocked by the operating system.";
    } else if (error?.name === "NotFoundError") {
      message = "No microphone was found.";
    } else if (error?.name === "NotReadableError") {
      message =
        "The microphone could not be started. It may already be in use.";
    } else if (error?.name === "AbortError") {
      return;
    }
    this.#utteranceGeneration++;
    this.#abortPending();
    this.#detector?.reset();
    void this.#stopCaptureOnly();
    this.#activeTask = false;
    this.#partial = "";
    this.#error = message;
    this.#state = this.#mode === "voice" ? "error" : "off";
    this.#statusText = message;
    this.#callbacks.onVoiceError?.(message);
    this.#publish();
  }

  #onWindowBlur() {
    if (!this.#captureActive && !this.#starting) {
      return;
    }
    if (this.#settings.inputMode === "push-to-talk") {
      this.#utteranceGeneration++;
      this.#abortPending();
      this.#detector?.reset();
      this.#partial = "";
      this.#pttHeld = false;
      void this.#stopCaptureOnly();
      this.#setState(this.#activeTask ? "working" : "idle");
      return;
    }
    const task = this.#activeTask;
    this.pauseForSafety();
    this.#setState(task ? "working" : "idle");
  }

  #onUnload() {
    this.#utteranceGeneration++;
    this.#abortPending();
    this.#detector?.reset();
    this.#partial = "";
    this.#pttHeld = false;
    void this.#stopCaptureOnly();
  }

  #onKeyDown(event) {
    if (
      !event.ctrlKey ||
      !event.shiftKey ||
      event.altKey ||
      event.metaKey ||
      event.code !== "Space"
    ) {
      return;
    }
    const target = event.target;
    if (
      target?.closest?.(
        "input, textarea, select, [contenteditable='true'], [contenteditable='']"
      )
    ) {
      return;
    }
    event.preventDefault();
    event.stopPropagation();
    if (event.repeat) {
      return;
    }
    if (this.#mode !== "voice") {
      this.#callbacks.onRequestVoiceMode?.();
    }
    if (this.#mode !== "voice") {
      return;
    }
    if (this.#settings.inputMode === "push-to-talk") {
      this.#pttHeld = true;
      void this.startListening();
      return;
    }
    void this.toggleListening();
  }

  #onKeyUp(event) {
    if (event.code !== "Space" || !this.#pttHeld) {
      return;
    }
    event.preventDefault();
    this.#pttHeld = false;
    if (this.#settings.inputMode === "push-to-talk") {
      void this.stopListening({ finalize: true });
    }
  }

  destroy() {
    if (this.#destroyed) {
      return;
    }
    this.#destroyed = true;
    for (const remove of this.#windowListeners) {
      try {
        remove();
      } catch {}
    }
    this.#windowListeners = [];
    this.#utteranceGeneration++;
    this.#abortPending();
    this.#detector?.reset();
    void this.#stopCaptureOnly();
    this.#hud?.destroy();
    this.#hud = null;
  }
}
