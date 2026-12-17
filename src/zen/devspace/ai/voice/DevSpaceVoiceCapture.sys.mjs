/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

import { PcmResampler } from "resource:///modules/zen/devspace/ai/voice/voice-utils.mjs";

const WORKLET_URL =
  "resource:///modules/zen/devspace/ai/voice/voice-worklet.js";

function levelFromBlock(buffer) {
  const samples = new Int16Array(buffer);
  if (!samples.length) {
    return 0;
  }
  let power = 0;
  for (const sample of samples) {
    const normalized = sample / 32768;
    power += normalized * normalized;
  }
  const rms = Math.sqrt(power / samples.length);
  return Math.max(0, Math.min(1, rms * 6));
}

export class DevSpaceVoiceCapture {
  #window;
  #callbacks;
  #stream = null;
  #context = null;
  #source = null;
  #worklet = null;
  #script = null;
  #sink = null;
  #track = null;
  #endedHandler = null;
  #active = false;
  #stopping = null;

  constructor(window, callbacks = {}) {
    this.#window = window;
    this.#callbacks = callbacks;
  }

  get active() {
    return this.#active;
  }

  static isSupported(window) {
    return !!(
      window?.navigator?.mediaDevices?.getUserMedia && window?.AudioContext
    );
  }

  #deliver(buffer) {
    if (!this.#active) {
      return;
    }
    const level = levelFromBlock(buffer);
    try {
      this.#callbacks.onLevel?.(level);
      this.#callbacks.onChunk?.(buffer);
    } catch (error) {
      this.#callbacks.onError?.(error);
    }
  }

  async #createContext() {
    const AudioContextClass = this.#window.AudioContext;
    if (!AudioContextClass) {
      throw new Error("Audio capture is not available in this browser window.");
    }
    try {
      return new AudioContextClass({
        sampleRate: 16000,
        latencyHint: "interactive",
      });
    } catch {
      return new AudioContextClass({ latencyHint: "interactive" });
    }
  }

  async #setupWorklet(stream, context) {
    if (!context.audioWorklet?.addModule || !this.#window.AudioWorkletNode) {
      return false;
    }
    let timer = 0;
    try {
      await Promise.race([
        context.audioWorklet.addModule(WORKLET_URL),
        new Promise((_, reject) => {
          timer = this.#window.setTimeout(
            () => reject(new Error("Audio worklet loading timed out.")),
            1200
          );
        }),
      ]);
    } finally {
      if (timer) {
        this.#window.clearTimeout(timer);
      }
    }
    const source = context.createMediaStreamSource(stream);
    const worklet = new this.#window.AudioWorkletNode(
      context,
      "devspace-voice-pcm",
      {
        numberOfInputs: 1,
        numberOfOutputs: 1,
        outputChannelCount: [1],
        channelCount: 1,
        channelCountMode: "explicit",
      }
    );
    worklet.port.onmessage = event => {
      const data = event.data;
      if (data && data.byteLength === 640) {
        this.#deliver(data);
      }
    };
    worklet.onprocessorerror = () => {
      this.#callbacks.onError?.(new Error("Microphone processing stopped."));
      this.stop()
        .then(() => this.#callbacks.onEnded?.())
        .catch(() => {});
    };
    const sink = context.createGain();
    sink.gain.value = 0;
    source.connect(worklet);
    worklet.connect(sink);
    sink.connect(context.destination);
    this.#source = source;
    this.#worklet = worklet;
    this.#sink = sink;
    return true;
  }

  #setupScriptProcessor(stream, context) {
    const source = context.createMediaStreamSource(stream);
    const script = context.createScriptProcessor(1024, 1, 1);
    const resampler = new PcmResampler(context.sampleRate, 16000, 320);
    script.onaudioprocess = event => {
      if (!this.#active) {
        return;
      }
      const channel = event.inputBuffer.getChannelData(0);
      for (const block of resampler.push(channel)) {
        this.#deliver(block);
      }
    };
    const sink = context.createGain();
    sink.gain.value = 0;
    source.connect(script);
    script.connect(sink);
    sink.connect(context.destination);
    this.#source = source;
    this.#script = script;
    this.#sink = sink;
  }

  async start() {
    if (this.#active) {
      return;
    }
    if (this.#stopping) {
      await this.#stopping;
    }
    const media = this.#window.navigator?.mediaDevices;
    if (!media?.getUserMedia) {
      throw new Error(
        "Microphone capture is not available in this browser window."
      );
    }
    const stream = await media.getUserMedia({
      audio: {
        channelCount: 1,
        echoCancellation: true,
        noiseSuppression: true,
        autoGainControl: true,
      },
      video: false,
    });
    const track = stream.getAudioTracks()[0];
    if (!track || track.readyState === "ended") {
      for (const item of stream.getTracks()) {
        item.stop();
      }
      throw new Error("No microphone is available.");
    }
    let context = null;
    try {
      context = await this.#createContext();
      this.#stream = stream;
      this.#track = track;
      this.#context = context;
      this.#active = true;
      this.#endedHandler = () => {
        if (!this.#active) {
          return;
        }
        this.stop()
          .then(() => this.#callbacks.onEnded?.())
          .catch(() => this.#callbacks.onEnded?.());
      };
      track.addEventListener("ended", this.#endedHandler);
      let workletReady = false;
      try {
        workletReady = await this.#setupWorklet(stream, context);
      } catch {
        workletReady = false;
      }
      if (!workletReady) {
        this.#setupScriptProcessor(stream, context);
      }
      if (context.state === "suspended") {
        let timer = 0;
        await Promise.race([
          context.resume().catch(() => {}),
          new Promise(resolve => {
            timer = this.#window.setTimeout(resolve, 1500);
          }),
        ]);
        if (timer) {
          this.#window.clearTimeout(timer);
        }
        if (context.state !== "running") {
          throw new Error("The microphone audio context could not start.");
        }
      }
    } catch (error) {
      await this.stop().catch(() => {});
      throw error;
    }
  }

  async stop() {
    if (this.#stopping) {
      await this.#stopping;
      return;
    }
    this.#active = false;
    const stream = this.#stream;
    const context = this.#context;
    const source = this.#source;
    const worklet = this.#worklet;
    const script = this.#script;
    const sink = this.#sink;
    const track = this.#track;
    const endedHandler = this.#endedHandler;
    this.#stream = null;
    this.#context = null;
    this.#source = null;
    this.#worklet = null;
    this.#script = null;
    this.#sink = null;
    this.#track = null;
    this.#endedHandler = null;
    this.#stopping = (async () => {
      if (track && endedHandler) {
        track.removeEventListener("ended", endedHandler);
      }
      if (worklet) {
        worklet.port.onmessage = null;
        worklet.onprocessorerror = null;
        try {
          worklet.disconnect();
        } catch {}
      }
      if (script) {
        script.onaudioprocess = null;
        try {
          script.disconnect();
        } catch {}
      }
      if (source) {
        try {
          source.disconnect();
        } catch {}
      }
      if (sink) {
        try {
          sink.disconnect();
        } catch {}
      }
      if (stream) {
        for (const item of stream.getTracks()) {
          try {
            item.stop();
          } catch {}
        }
      }
      if (context && context.state !== "closed") {
        try {
          await context.close();
        } catch {}
      }
      this.#callbacks.onLevel?.(0);
    })();
    try {
      await this.#stopping;
    } finally {
      this.#stopping = null;
    }
  }
}
