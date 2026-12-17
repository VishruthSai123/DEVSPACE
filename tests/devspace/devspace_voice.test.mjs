import test from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { createServer } from "node:http";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

import {
  VoiceActivityDetector,
  PcmResampler,
  cleanTranscript,
  isVoiceStopCommand,
  parseWav,
  pcm16Rms,
  pcmToWav,
} from "../../src/zen/devspace/ai/voice/voice-utils.mjs";
import { matchVoiceCommand } from "../../src/zen/devspace/ai/harness/voice-commands.mjs";
import {
  VoiceSpeechService,
  normalizeLocalEndpoint,
} from "../../src/zen/devspace/ai/harness/voice-service.mjs";

const SERVER = fileURLToPath(
  new URL("../../src/zen/devspace/ai/harness/server.mjs", import.meta.url)
);
const TOKEN = "devspace-voice-test-token";

const quietBlock = () => new Int16Array(320);
const loudBlock = (value = 2500) => new Int16Array(320).fill(value);

async function waitFor(check, message = "condition", timeout = 6000) {
  const started = Date.now();
  while (Date.now() - started < timeout) {
    const result = await check();
    if (result) {
      return result;
    }
    await new Promise(resolve => setTimeout(resolve, 20));
  }
  throw new Error(`Timed out waiting for ${message}`);
}

async function listen(server) {
  await new Promise((resolve, reject) => {
    server.once("error", reject);
    server.listen(0, "127.0.0.1", resolve);
  });
  return server.address().port;
}

async function startFakeWhisper() {
  const requests = [];
  const server = createServer((request, response) => {
    const chunks = [];
    request.on("data", chunk => chunks.push(chunk));
    request.on("end", () => {
      requests.push({
        url: request.url,
        contentType: request.headers["content-type"] || "",
        body: Buffer.concat(chunks),
      });
      response.writeHead(200, { "Content-Type": "application/json" });
      response.end(
        JSON.stringify({
          text: request.url.includes("transcriptions")
            ? "  openai   transcript  "
            : "  Scroll   down.  ",
        })
      );
    });
  });
  const port = await listen(server);
  return { server, port, requests };
}

test("voice activity detector emits partial, early, resume, and final events", () => {
  const vad = new VoiceActivityDetector();
  for (let index = 0; index < 10; index++) {
    assert.deepEqual(vad.push(quietBlock()), []);
  }
  let events = [];
  for (let index = 0; index < 4; index++) {
    events = events.concat(vad.push(loudBlock()));
  }
  assert.deepEqual(
    events.map(event => event.type),
    ["speech_start"]
  );

  for (let index = 0; index < 15; index++) {
    events = events.concat(vad.push(loudBlock()));
  }
  const partial = events.find(event => event.type === "partial");
  assert.ok(partial);
  assert.equal(partial.pcm.length, 15 * 320 + 10 * 320 + 4 * 320);
  assert.equal(partial.durationMs, (15 + 10 + 4) * 20);

  events = [];
  for (let index = 0; index < 6; index++) {
    events = events.concat(vad.push(quietBlock()));
  }
  assert.equal(events.filter(event => event.type === "early").length, 1);
  assert.equal(events.some(event => event.type === "final"), false);

  events = vad.push(loudBlock());
  assert.deepEqual(
    events.map(event => event.type),
    ["speech_resume"]
  );

  events = [];
  for (let index = 0; index < 12; index++) {
    events = events.concat(vad.push(quietBlock()));
  }
  assert.equal(events.some(event => event.type === "final"), false);
  events = events.concat(vad.push(quietBlock()));
  const final = events.find(event => event.type === "final");
  assert.ok(final);
  assert.equal(final.pcm.length, final.durationMs / 20 * 320);
  assert.equal(vad.active, false);
});

test("voice activity detector flush ends push-to-talk audio and WAV is valid", () => {
  const vad = new VoiceActivityDetector();
  for (let index = 0; index < 8; index++) {
    vad.push(quietBlock());
  }
  for (let index = 0; index < 4; index++) {
    vad.push(loudBlock(3500));
  }
  const final = vad.flush();
  assert.ok(final);
  assert.equal(final.type, "final");
  assert.equal(final.pcm.length, 12 * 320);
  assert.equal(vad.flush(), null);
  const wav = pcmToWav(final.pcm);
  const meta = parseWav(wav);
  assert.equal(meta.sampleRate, 16000);
  assert.equal(meta.channels, 1);
  assert.equal(meta.bits, 16);
  assert.equal(meta.durationMs, 240);
  assert.equal(pcm16Rms(loudBlock(1000)), 1000);
  assert.equal(cleanTranscript("  hi\u0000 there\n\nnow  "), "hi there now");
  assert.equal(isVoiceStopCommand("Stop."), true);
  assert.equal(isVoiceStopCommand("stop the music"), false);
  assert.throws(() => parseWav(new Uint8Array(10)), /too short|missing/i);
});

test("PCM resampler converts 32 kHz audio into 20 ms 16 kHz blocks", () => {
  const resampler = new PcmResampler(32000, 16000, 320);
  const input = new Float32Array(640).fill(0.25);
  const blocks = resampler.push(input);
  assert.equal(blocks.length, 1);
  const samples = new Int16Array(blocks[0]);
  assert.equal(samples.length, 320);
  assert.ok(Math.abs(samples[10] - 8192) <= 1);
});

test("voice commands match only exact browser scroll phrases", () => {
  assert.deepEqual(matchVoiceCommand(" Scroll down. "), {
    id: "scroll-down",
    tool: "browser_scroll",
    args: { direction: "down", ref: "" },
    label: "Scrolled down",
  });
  assert.equal(matchVoiceCommand("page up")?.args.direction, "up");
  assert.equal(matchVoiceCommand("scroll down a little")?.id, "scroll-down");
  assert.equal(matchVoiceCommand("scroll down and click Save"), null);
  assert.equal(matchVoiceCommand("scroll down please now"), null);
  assert.equal(matchVoiceCommand(""), null);
  assert.equal(matchVoiceCommand("open the terminal"), null);
});

test("local speech service validates endpoint, audio, and provider response", async () => {
  const whisper = await startFakeWhisper();
  try {
    const wav = pcmToWav(new Int16Array(1600).fill(1200));
    const endpoint = `http://127.0.0.1:${whisper.port}/`;
    assert.equal(normalizeLocalEndpoint(endpoint), `http://127.0.0.1:${whisper.port}`);
    assert.equal(normalizeLocalEndpoint("https://api.example.com"), "");
    assert.equal(normalizeLocalEndpoint("http://user:pass@127.0.0.1:8178"), "");

    const service = new VoiceSpeechService({
      settings: () => ({
        voice: {
          speechBackend: "local",
          localEndpoint: endpoint,
          language: "auto",
        },
      }),
    });
    const status = service.status();
    assert.equal(status.configured, true);
    assert.equal(status.ready, true);
    assert.equal(status.endpoint, `http://127.0.0.1:${whisper.port}`);
    assert.equal(status.audioPersistence, false);
    const result = await service.transcribe(wav, { language: "en" });
    assert.equal(result.text, "Scroll down.");
    assert.equal(result.backend, "local-whisper");
    assert.equal(whisper.requests.length, 1);
    assert.equal(whisper.requests[0].url, "/inference");
    assert.match(whisper.requests[0].contentType, /multipart\/form-data/);
    assert.ok(whisper.requests[0].body.includes(Buffer.from("speech.wav")));
    assert.ok(whisper.requests[0].body.includes(Buffer.from("RIFF")));
    assert.ok(whisper.requests[0].body.includes(Buffer.from("en")));

    const openai = new VoiceSpeechService({
      settings: () => ({
        voice: {
          speechBackend: "local",
          localEndpoint: `http://127.0.0.1:${whisper.port}/v1/audio/transcriptions`,
        },
      }),
    });
    const openaiResult = await openai.transcribe(wav, { language: "auto" });
    assert.equal(openaiResult.text, "openai transcript");
    assert.equal(whisper.requests[1].url, "/v1/audio/transcriptions");
    assert.ok(whisper.requests[1].body.includes(Buffer.from("whisper-1")));

    const missing = new VoiceSpeechService({ settings: () => ({ voice: {} }) });
    assert.equal(missing.status().configured, false);
    assert.match(missing.status().error, /local Whisper endpoint/i);
    await assert.rejects(
      missing.transcribe(wav),
      error => error.code === "voice_not_configured"
    );
    await assert.rejects(
      service.transcribe(new Uint8Array([1, 2, 3])),
      error => error.code === "voice_audio_invalid"
    );

    const external = new VoiceSpeechService({
      settings: () => ({ voice: { localEndpoint: "https://example.com" } }),
    });
    assert.equal(external.status().configured, false);
    assert.match(external.status().error, /loopback/i);
  } finally {
    await new Promise(resolve => whisper.server.close(resolve));
  }
});

async function startHarness(dataDir) {
  const requests = [];
  const child = spawn(
    process.execPath,
    [SERVER, "--port", "0", "--data-dir", dataDir],
    { stdio: ["pipe", "pipe", "pipe"], windowsHide: true }
  );
  let baseUrl = "";
  let buffer = "";
  let pageUrl = "https://example.com/page";
  const respond = (id, result) => {
    child.stdin.write(
      JSON.stringify({ type: "browser-response", id, ok: true, result }) + "\n"
    );
  };
  const answerBrowser = message => {
    requests.push({ method: message.method, params: message.params });
    if (message.method === "resetTask") {
      respond(message.id, {});
    } else if (message.method === "pageMeta") {
      respond(message.id, {
        tabId: "tab-1",
        url: pageUrl,
        title: pageUrl.includes("blocked") ? "Blocked" : "Example",
        viewportWidth: 1280,
        viewportHeight: 720,
      });
    } else if (message.method === "scroll") {
      respond(message.id, {
        ok: true,
        tabId: "tab-1",
        url: pageUrl,
        title: pageUrl.includes("blocked") ? "Blocked" : "Example",
        action: { ok: true, x: 0, y: 700 },
      });
    } else {
      respond(message.id, { ok: true });
    }
  };
  await new Promise((resolve, reject) => {
    const timer = setTimeout(
      () => reject(new Error("voice harness did not become ready")),
      15000
    );
    child.stdout.setEncoding("utf8");
    child.stdout.on("data", chunk => {
      buffer += chunk;
      let newline;
      while ((newline = buffer.indexOf("\n")) >= 0) {
        const line = buffer.slice(0, newline).trim();
        buffer = buffer.slice(newline + 1);
        if (!line) {
          continue;
        }
        let message;
        try {
          message = JSON.parse(line);
        } catch {
          continue;
        }
        if (message.type === "ready") {
          clearTimeout(timer);
          baseUrl = `http://127.0.0.1:${message.port}`;
          resolve();
        } else if (message.type === "browser-request") {
          answerBrowser(message);
        }
      }
    });
    child.stderr.setEncoding("utf8");
    child.stderr.on("data", () => {});
    child.on("error", error => {
      clearTimeout(timer);
      reject(error);
    });
    child.stdin.write(JSON.stringify({ type: "init", token: TOKEN }) + "\n");
  });
  const request = (path, options = {}) =>
    fetch(`${baseUrl}${path}`, {
      ...options,
      headers: {
        Authorization: `Bearer ${TOKEN}`,
        "Content-Type": "application/json",
        ...(options.headers || {}),
      },
    });
  return {
    child,
    request,
    requests,
    setPageUrl: value => {
      pageUrl = value;
    },
  };
}

test("harness exposes settings, local transcription, and policy-checked fast voice turns", async () => {
  const dataDir = mkdtempSync(join(tmpdir(), "devspace-voice-harness-"));
  const whisper = await startFakeWhisper();
  const harness = await startHarness(dataDir);
  try {
    const health = await (await harness.request("/health")).json();
    assert.equal(health.settings.voice.mode, "agent");
    assert.equal(health.settings.voice.consent, false);
    assert.equal(health.voice.configured, false);
    assert.equal(health.policy.voice.input, "local-whisper");
    assert.ok(health.policy.voice.fastCommands.includes("scroll down"));

    const wav = pcmToWav(new Int16Array(1600).fill(1500));
    const missing = await harness.request("/voice/transcribe", {
      method: "POST",
      headers: { "Content-Type": "audio/wav" },
      body: wav,
    });
    assert.equal(missing.status, 503);
    assert.equal((await missing.json()).code, "voice_not_configured");

    const settingsPath = join(dataDir, "settings.json");
    const writeSettings = value => {
      writeFileSync(settingsPath, JSON.stringify(value));
    };
    writeSettings({
      version: 3,
      voice: {
        mode: "voice",
        inputMode: "push-to-talk",
        localEndpoint: `http://127.0.0.1:${whisper.port}`,
        language: "en",
        consent: true,
      },
    });
    await new Promise(resolve => setTimeout(resolve, 25));
    const transcribed = await harness.request("/voice/transcribe", {
      method: "POST",
      headers: { "Content-Type": "audio/wav" },
      body: wav,
    });
    assert.equal(transcribed.status, 200);
    const transcript = await transcribed.json();
    assert.equal(transcript.text, "Scroll down.");
    assert.equal(transcript.backend, "local-whisper");

    const badMode = await harness.request("/voice/turn", {
      method: "POST",
      body: JSON.stringify({ inputMode: "text", prompt: "scroll down" }),
    });
    assert.equal(badMode.status, 400);

    const turn = await harness.request("/voice/turn", {
      method: "POST",
      body: JSON.stringify({
        inputMode: "voice",
        prompt: "Scroll down.",
        voiceTurnId: "voice-turn-1",
        approvalMode: "auto",
        targetTabId: "tab-1",
        targetUrl: "https://example.com/page",
        targetTitle: "Example",
      }),
    });
    assert.equal(turn.status, 202);
    const turnData = await turn.json();
    assert.equal(turnData.task.engine, "voice-local");
    assert.equal(turnData.task.local, true);
    await waitFor(
      () => harness.requests.some(item => item.method === "scroll"),
      "voice scroll dispatch"
    );
    await waitFor(async () => {
      const state = await (await harness.request("/health")).json();
      return state.task === null;
    }, "fast voice turn completion");
    assert.deepEqual(
      harness.requests.map(item => item.method),
      ["resetTask", "pageMeta", "scroll"]
    );
    assert.deepEqual(harness.requests[2].params, { direction: "down", ref: "" });

    const audit = await (await harness.request("/audit?limit=50")).json();
    const scrollAudit = audit.entries.find(
      entry => entry.tool === "browser_scroll" && entry.ok
    );
    assert.ok(scrollAudit);
    assert.equal(scrollAudit.source, "voice_local");
    assert.equal(scrollAudit.args.direction, "down");
    const history = await (await harness.request("/history?limit=10")).json();
    assert.equal(history.tasks[0].inputMode, "voice");
    assert.equal(history.tasks[0].prompt, "Scroll down.");

    await harness.request("/policy", {
      method: "POST",
      body: JSON.stringify({
        sitePolicies: [
          { origin: "https://blocked.example", decision: "deny", scope: "persistent" },
        ],
      }),
    });
    const before = harness.requests.length;
    harness.setPageUrl("https://blocked.example/private");
    const blockedTurn = await harness.request("/voice/turn", {
      method: "POST",
      body: JSON.stringify({
        inputMode: "voice",
        prompt: "scroll up",
        voiceTurnId: "voice-turn-2",
        approvalMode: "auto",
        targetTabId: "tab-1",
        targetUrl: "https://blocked.example/private",
        targetTitle: "Blocked",
      }),
    });
    assert.equal(blockedTurn.status, 202);
    await waitFor(async () => {
      const state = await (await harness.request("/health")).json();
      return state.task === null;
    }, "blocked fast voice turn completion");
    const blockedRequests = harness.requests.slice(before);
    assert.equal(blockedRequests.some(item => item.method === "scroll"), false);
    const blockedAudit = await (await harness.request("/audit?limit=50")).json();
    assert.ok(
      blockedAudit.entries.some(
        entry =>
          entry.tool === "browser_scroll" &&
          entry.ok === false &&
          /blocked by your DEVSPACE site policy/i.test(entry.error || "")
      )
    );
  } finally {
    harness.child.kill();
    await new Promise(resolve => whisper.server.close(resolve));
    rmSync(dataDir, { recursive: true, force: true, maxRetries: 8, retryDelay: 100 });
  }
});
