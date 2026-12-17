/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

/* global AudioWorkletProcessor, registerProcessor, sampleRate */

class DevSpaceVoicePcmProcessor extends AudioWorkletProcessor {
  constructor() {
    super();
    const inputRate = Number(sampleRate) > 0 ? Number(sampleRate) : 16000;
    this.ratio = Math.max(0.25, inputRate / 16000);
    this.queue = [];
    this.nextIndex = 0;
    this.output = new Int16Array(320);
    this.offset = 0;
  }

  process(inputs) {
    const input = inputs[0] && inputs[0][0];
    if (input && input.length) {
      for (let index = 0; index < input.length; index++) {
        this.queue.push(input[index]);
      }
    } else {
      for (let index = 0; index < 128; index++) {
        this.queue.push(0);
      }
    }
    let guard = 0;
    while (this.nextIndex + 1 < this.queue.length && guard++ < 4096) {
      const base = Math.floor(this.nextIndex);
      const fraction = this.nextIndex - base;
      const value =
        this.queue[base] * (1 - fraction) + this.queue[base + 1] * fraction;
      this.output[this.offset++] = Math.max(
        -32768,
        Math.min(32767, Math.round(value * 32767))
      );
      if (this.offset === this.output.length) {
        const copy = new Int16Array(this.output);
        this.port.postMessage(copy.buffer, [copy.buffer]);
        this.offset = 0;
      }
      this.nextIndex += this.ratio;
    }
    const drop = Math.floor(this.nextIndex);
    if (drop > 0) {
      this.queue.splice(0, drop);
      this.nextIndex -= drop;
    }
    return true;
  }
}

registerProcessor("devspace-voice-pcm", DevSpaceVoicePcmProcessor);
