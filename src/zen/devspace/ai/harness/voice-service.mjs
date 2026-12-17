/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

const MAX_TRANSCRIPTION_BYTES = 2_100_000;

function cleanText(value, max = 4000) {
  let output = "";
  for (const character of String(value ?? "")) {
    const code = character.codePointAt(0);
    output +=
      (code < 32 || code === 127) && !/\s/.test(character) ? " " : character;
  }
  return output.replace(/\s+/g, " ").trim().slice(0, max);
}

function validateWav(buffer) {
  if (!buffer || buffer.byteLength < 44) {
    throw new Error("Speech audio is missing or too short.");
  }
  const view = new DataView(
    buffer.buffer,
    buffer.byteOffset || 0,
    buffer.byteLength
  );
  const text = (offset, count) => {
    let value = "";
    for (let index = 0; index < count; index++) {
      value += String.fromCharCode(view.getUint8(offset + index));
    }
    return value;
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
  const bits = view.getUint16(34, true);
  const rate = view.getUint32(24, true);
  if (format !== 1 || channels !== 1 || bits !== 16) {
    throw new Error("Speech audio must be mono 16-bit PCM WAV.");
  }
  if (rate < 8000 || rate > 48000) {
    throw new Error("Speech audio sample rate is not supported.");
  }
  const dataSize = Math.min(view.getUint32(40, true), buffer.byteLength - 44);
  if (dataSize <= 0) {
    throw new Error("Speech audio has no PCM data.");
  }
  const durationMs = (dataSize / (rate * 2)) * 1000;
  if (durationMs < 80 || durationMs > 31000) {
    throw new Error("Speech audio duration is out of range.");
  }
}

export function isLoopbackHost(hostname) {
  const host = String(hostname || "").toLowerCase();
  return (
    host === "localhost" ||
    host === "127.0.0.1" ||
    host === "[::1]" ||
    host === "::1"
  );
}

export function normalizeLocalEndpoint(value) {
  const text = String(value || "").trim();
  if (
    !text ||
    text.length > 500 ||
    /[\r\n]/.test(text) ||
    text.includes("\u0000")
  ) {
    return "";
  }
  try {
    const url = new URL(text);
    if (!["http:", "https:"].includes(url.protocol)) {
      return "";
    }
    if (url.username || url.password || url.hash) {
      return "";
    }
    if (!isLoopbackHost(url.hostname)) {
      return "";
    }
    if (url.pathname.length > 300) {
      return "";
    }
    return `${url.origin}${url.pathname.replace(/\/+$/, "")}`;
  } catch {
    return "";
  }
}

function transcriptionUrl(endpoint) {
  if (/\/(?:inference|audio\/transcriptions)$/i.test(endpoint)) {
    return endpoint;
  }
  return `${endpoint}/inference`;
}

function isOpenAICompatibleEndpoint(url) {
  return /\/audio\/transcriptions$/i.test(url.pathname);
}

export class VoiceSpeechService {
  constructor({
    settings = () => ({}),
    env = globalThis.process?.env || {},
    fetchImpl = globalThis.fetch,
  } = {}) {
    this.settings = settings;
    this.env = env;
    this.fetch = fetchImpl;
  }

  #config() {
    const voice = this.settings()?.voice || {};
    const configured = normalizeLocalEndpoint(voice.localEndpoint || "");
    const fromEnvironment =
      !configured && this.env.DEVSPACE_WHISPER_ENDPOINT
        ? normalizeLocalEndpoint(this.env.DEVSPACE_WHISPER_ENDPOINT)
        : "";
    const endpoint = configured || fromEnvironment;
    const backend = voice.speechBackend === "realtime" ? "realtime" : "local";
    let error = "";
    if (backend === "local") {
      if (!endpoint) {
        const raw = voice.localEndpoint || this.env.DEVSPACE_WHISPER_ENDPOINT;
        error = raw
          ? "The local speech endpoint must be an HTTP loopback URL such as http://127.0.0.1:8178."
          : "No local Whisper endpoint is configured. Set one in AI settings -> Voice.";
      }
    } else {
      error =
        "Cloud realtime speech is not enabled in this workflow. Local Whisper remains the active speech path.";
    }
    let source = "none";
    if (configured) {
      source = "settings";
    } else if (fromEnvironment) {
      source = "environment";
    }
    return {
      backend,
      endpoint,
      source,
      language: voice.language || "auto",
      error,
    };
  }

  status() {
    const config = this.#config();
    const realtimeProvider = this.settings()?.voice?.realtimeProvider || "off";
    return {
      backend: config.backend,
      configured: config.backend === "local" && !!config.endpoint,
      ready: config.backend === "local" && !!config.endpoint && !config.error,
      endpoint: config.endpoint,
      source: config.source,
      language: config.language,
      error: config.error,
      localOnly: true,
      audioPersistence: false,
      realtime: {
        provider: realtimeProvider,
        available: false,
        reason:
          "Local Whisper is the active speech path in this build. Cloud realtime is opt-in and not configured.",
      },
    };
  }

  async transcribe(audio, { language = "auto", signal } = {}) {
    const config = this.#config();
    if (config.backend !== "local") {
      const error = new Error(config.error);
      error.code = "voice_realtime_unavailable";
      throw error;
    }
    if (!config.endpoint) {
      const error = new Error(config.error);
      error.code = "voice_not_configured";
      throw error;
    }
    let bytes = null;
    if (audio instanceof Uint8Array) {
      bytes = audio;
    } else if (ArrayBuffer.isView(audio)) {
      bytes = new Uint8Array(audio.buffer, audio.byteOffset, audio.byteLength);
    } else {
      bytes = new Uint8Array(audio || new ArrayBuffer(0));
    }
    if (!bytes.byteLength || bytes.byteLength > MAX_TRANSCRIPTION_BYTES) {
      const error = new Error("Speech audio is missing or too long.");
      error.code = "voice_audio_invalid";
      throw error;
    }
    try {
      validateWav(bytes);
    } catch (validationError) {
      validationError.code = "voice_audio_invalid";
      throw validationError;
    }

    const target = transcriptionUrl(config.endpoint);
    let url;
    try {
      url = new URL(target);
    } catch {
      const error = new Error("The local Whisper endpoint is invalid.");
      error.code = "voice_not_configured";
      throw error;
    }
    const form = new FormData();
    form.append("file", new Blob([bytes], { type: "audio/wav" }), "speech.wav");
    const languageValue = cleanText(language, 20);
    if (isOpenAICompatibleEndpoint(url)) {
      form.append("model", "whisper-1");
      if (languageValue && languageValue !== "auto") {
        form.append("language", languageValue);
      }
    } else {
      form.append("response_format", "json");
      if (languageValue && languageValue !== "auto") {
        form.append("language", languageValue);
      }
    }
    const timeout = AbortSignal.timeout(25000);
    const combined = signal ? AbortSignal.any([signal, timeout]) : timeout;
    const started = Date.now();
    let response;
    try {
      response = await this.fetch(url.href, {
        method: "POST",
        body: form,
        signal: combined,
        redirect: "error",
      });
    } catch (error) {
      if (signal?.aborted) {
        throw error;
      }
      const failure = new Error(
        error?.name === "TimeoutError"
          ? "The local speech service timed out."
          : "The local speech service could not be reached."
      );
      failure.code = "voice_unreachable";
      throw failure;
    }
    if (!response.ok) {
      const failure = new Error(
        `The local speech service returned HTTP ${response.status}.`
      );
      failure.code = "voice_failed";
      throw failure;
    }
    let data;
    try {
      data = await response.json();
    } catch {
      const failure = new Error(
        "The local speech service returned invalid JSON."
      );
      failure.code = "voice_failed";
      throw failure;
    }
    let text = "";
    if (typeof data?.text === "string") {
      text = data.text;
    } else if (typeof data?.transcription === "string") {
      text = data.transcription;
    } else if (Array.isArray(data?.segments)) {
      text = data.segments
        .map(segment => (typeof segment?.text === "string" ? segment.text : ""))
        .join(" ");
    }
    return {
      text: cleanText(text),
      ms: Date.now() - started,
      backend: "local-whisper",
    };
  }
}
