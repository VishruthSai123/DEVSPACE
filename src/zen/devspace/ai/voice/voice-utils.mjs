/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

export const VOICE_SAMPLE_RATE = 16000;
export const VOICE_BLOCK_MS = 20;
export const VOICE_BLOCK_SAMPLES = (VOICE_SAMPLE_RATE * VOICE_BLOCK_MS) / 1000;
export const VOICE_MAX_BLOCKS = 1500;

function toInt16View(input) {
  if (ArrayBuffer.isView(input)) {
    return new Int16Array(
      input.buffer,
      input.byteOffset,
      Math.floor(input.byteLength / 2)
    );
  }
  if (Object.prototype.toString.call(input) === "[object ArrayBuffer]") {
    return new Int16Array(input);
  }
  return null;
}

export function pcm16Rms(input) {
  const samples = toInt16View(input);
  if (!samples?.length) {
    return 0;
  }
  let power = 0;
  for (const sample of samples) {
    power += sample * sample;
  }
  return Math.sqrt(power / samples.length);
}

export function pcmToWav(input, sampleRate = VOICE_SAMPLE_RATE) {
  const samples = toInt16View(input);
  if (!samples) {
    throw new Error("Expected PCM16 audio.");
  }
  const dataSize = samples.length * 2;
  const buffer = new ArrayBuffer(44 + dataSize);
  const view = new DataView(buffer);
  const writeText = (offset, text) => {
    for (let index = 0; index < text.length; index++) {
      view.setUint8(offset + index, text.charCodeAt(index));
    }
  };
  writeText(0, "RIFF");
  view.setUint32(4, 36 + dataSize, true);
  writeText(8, "WAVE");
  writeText(12, "fmt ");
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, 1, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  writeText(36, "data");
  view.setUint32(40, dataSize, true);
  new Int16Array(buffer, 44, samples.length).set(samples);
  return new Uint8Array(buffer);
}

export function parseWav(buffer) {
  let bytes = null;
  if (ArrayBuffer.isView(buffer)) {
    bytes = new Uint8Array(buffer.buffer, buffer.byteOffset, buffer.byteLength);
  } else if (
    Object.prototype.toString.call(buffer) === "[object ArrayBuffer]"
  ) {
    bytes = new Uint8Array(buffer);
  }
  if (!bytes || bytes.byteLength < 44) {
    throw new Error("Speech audio is missing or too short.");
  }
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const text = (offset, count) => {
    let result = "";
    for (let index = 0; index < count; index++) {
      result += String.fromCharCode(view.getUint8(offset + index));
    }
    return result;
  };
  if (
    text(0, 4) !== "RIFF" ||
    text(8, 4) !== "WAVE" ||
    text(12, 4) !== "fmt "
  ) {
    throw new Error("Speech audio must be a PCM WAV file.");
  }
  const format = view.getUint16(20, true);
  const channels = view.getUint16(22, true);
  const sampleRate = view.getUint32(24, true);
  const bits = view.getUint16(34, true);
  if (format !== 1 || channels !== 1 || bits !== 16) {
    throw new Error("Speech audio must be mono 16-bit PCM WAV.");
  }
  if (sampleRate < 8000 || sampleRate > 48000) {
    throw new Error("Speech audio sample rate is not supported.");
  }
  let offset = 12;
  let dataOffset = -1;
  let dataSize = 0;
  while (offset + 8 <= bytes.byteLength) {
    const id = text(offset, 4);
    const size = view.getUint32(offset + 4, true);
    if (id === "data") {
      dataOffset = offset + 8;
      dataSize = Math.min(size, bytes.byteLength - dataOffset);
      break;
    }
    offset += 8 + size + (size % 2);
  }
  if (dataOffset < 0 || dataSize <= 0) {
    throw new Error("Speech audio has no PCM data.");
  }
  if (dataSize > 2_100_000) {
    throw new Error("Speech audio is too long.");
  }
  const durationMs = Math.round((dataSize / (sampleRate * 2)) * 1000);
  if (durationMs < 80) {
    throw new Error("Speech audio is too short.");
  }
  if (durationMs > 31000) {
    throw new Error("Speech audio is too long.");
  }
  return { sampleRate, channels, bits, dataSize, durationMs };
}

export function cleanTranscript(value, maxLength = 4000) {
  let output = "";
  for (const character of String(value ?? "")) {
    const code = character.codePointAt(0);
    output +=
      (code < 32 || code === 127) && !/\s/.test(character) ? " " : character;
  }
  return output.replace(/\s+/g, " ").trim().slice(0, maxLength);
}

export function isVoiceStopCommand(value) {
  const text = cleanTranscript(value)
    .toLowerCase()
    .replace(/[.!?,;:]+$/g, "")
    .trim();
  return /^(?:stop|cancel|never ?mind|stop listening|cancel that)$/.test(text);
}

function concatParts(parts) {
  const output = new Int16Array(parts.length * VOICE_BLOCK_SAMPLES);
  let offset = 0;
  for (const part of parts) {
    output.set(part, offset);
    offset += part.length;
  }
  return output;
}

export class VoiceActivityDetector {
  constructor(options = {}) {
    this.endpointBlocks = Math.max(2, options.endpointBlocks ?? 13);
    this.earlyLeadBlocks = Math.max(
      1,
      Math.min(this.endpointBlocks - 1, options.earlyLeadBlocks ?? 7)
    );
    this.preRollBlocks = Math.max(1, options.preRollBlocks ?? 14);
    this.minSpeechBlocks = Math.max(1, options.minSpeechBlocks ?? 4);
    this.partialLoudBlocks = Math.max(1, options.partialLoudBlocks ?? 15);
    this.earlyMaxBlocks = Math.max(1, options.earlyMaxBlocks ?? 150);
    this.maxBlocks = Math.max(1, options.maxBlocks ?? VOICE_MAX_BLOCKS);
    this.minSpeechRms = Number(options.minSpeechRms) || 500;
    this.minQuietRms = Number(options.minQuietRms) || 320;
    this.noiseFloorMax = Number(options.noiseFloorMax) || 380;
    this.reset(true);
  }

  reset(full = false) {
    this.parts = [];
    this.preRoll = [];
    this.loudRun = 0;
    this.quietRun = 0;
    this.loudForPartial = 0;
    this.active = false;
    this.earlySent = false;
    if (full || this.noise === undefined) {
      this.noise = null;
    }
  }

  #isLoud(rms) {
    if (this.noise === null) {
      this.noise = Math.min(rms, this.noiseFloorMax);
    }
    const speech = Math.max(this.minSpeechRms, this.noise * 2.5);
    const quiet = Math.max(this.minQuietRms, this.noise * 1.6);
    const loud = rms >= speech;
    const isQuiet = rms <= quiet;
    if (!loud) {
      const rate = rms < this.noise ? 0.3 : 0.02;
      this.noise += (rms - this.noise) * rate;
    }
    return { loud, quiet: isQuiet };
  }

  #finalEvent() {
    const audio = concatParts(this.parts);
    const durationMs = this.parts.length * VOICE_BLOCK_MS;
    const event = { type: "final", pcm: audio, durationMs };
    this.reset();
    return event;
  }

  push(input) {
    const source = toInt16View(input);
    if (!source || source.length !== VOICE_BLOCK_SAMPLES) {
      return [];
    }
    const block = new Int16Array(source);
    const rms = pcm16Rms(block);
    const { loud, quiet } = this.#isLoud(rms);
    const events = [];

    if (!this.active) {
      this.preRoll.push(block);
      if (this.preRoll.length > this.preRollBlocks) {
        this.preRoll.shift();
      }
      this.loudRun = loud ? this.loudRun + 1 : 0;
      if (this.loudRun >= this.minSpeechBlocks) {
        this.parts = this.preRoll;
        this.preRoll = [];
        this.active = true;
        this.loudRun = 0;
        this.quietRun = 0;
        this.loudForPartial = 0;
        this.earlySent = false;
        events.push({ type: "speech_start" });
      }
      return events;
    }

    if (loud && this.quietRun > 0) {
      this.quietRun = 0;
      this.earlySent = false;
      events.push({ type: "speech_resume" });
    }

    this.parts.push(block);
    if (loud) {
      this.loudForPartial += 1;
      if (
        this.loudForPartial >= this.partialLoudBlocks &&
        this.parts.length <= this.earlyMaxBlocks
      ) {
        this.loudForPartial = 0;
        events.push({
          type: "partial",
          pcm: concatParts(this.parts),
          durationMs: this.parts.length * VOICE_BLOCK_MS,
        });
      }
    } else {
      this.loudForPartial = 0;
    }

    if (quiet) {
      this.quietRun += 1;
      const earlyAt = this.endpointBlocks - this.earlyLeadBlocks;
      if (
        !this.earlySent &&
        this.quietRun === earlyAt &&
        this.parts.length <= this.earlyMaxBlocks
      ) {
        this.earlySent = true;
        events.push({
          type: "early",
          pcm: concatParts(this.parts),
          durationMs: this.parts.length * VOICE_BLOCK_MS,
        });
      }
    } else {
      this.quietRun = 0;
    }

    if (
      this.quietRun >= this.endpointBlocks ||
      this.parts.length >= this.maxBlocks
    ) {
      events.push(this.#finalEvent());
    }
    return events;
  }

  flush() {
    if (!this.active) {
      return null;
    }
    return this.#finalEvent();
  }
}

export class PcmResampler {
  constructor(inputRate, outputRate = VOICE_SAMPLE_RATE, blockSamples = 320) {
    this.ratio = inputRate / outputRate;
    this.blockSamples = blockSamples;
    this.queue = [];
    this.nextIndex = 0;
    this.out = new Int16Array(blockSamples);
    this.offset = 0;
  }

  push(samples) {
    for (const sample of samples) {
      this.queue.push(sample);
    }
    const blocks = [];
    while (this.nextIndex + 1 < this.queue.length) {
      const index = Math.floor(this.nextIndex);
      const fraction = this.nextIndex - index;
      const value =
        this.queue[index] * (1 - fraction) + this.queue[index + 1] * fraction;
      this.out[this.offset++] = Math.round(
        Math.max(-1, Math.min(1, value)) * 32767
      );
      if (this.offset === this.blockSamples) {
        blocks.push(this.out.slice().buffer);
        this.offset = 0;
      }
      this.nextIndex += this.ratio;
    }
    const drop = Math.floor(this.nextIndex);
    if (drop > 0) {
      this.queue.splice(0, drop);
      this.nextIndex -= drop;
    }
    return blocks;
  }
}
