import test from "node:test";
import assert from "node:assert/strict";
import {
  DEFAULT_LIMITS,
  LIMIT_DEFINITIONS,
  normalizeAiSettings,
  normalizeLimits,
  normalizeProviderSettings,
} from "../../src/zen/devspace/ai/harness/ai-settings.mjs";

test("limit defaults are the production task limits", () => {
  assert.deepEqual(DEFAULT_LIMITS, {
    maxToolCalls: 80,
    taskTimeoutMinutes: 15,
    maxModelTurns: 40,
    batchMaxSteps: 40,
    parallelReadUrls: 4,
    parallelReadConcurrency: 3,
  });
  assert.equal(LIMIT_DEFINITIONS.length, 6);
  assert.deepEqual(normalizeLimits({}), DEFAULT_LIMITS);
});

test("limit values are clamped to safe bounds", () => {
  assert.deepEqual(
    normalizeLimits({
      maxToolCalls: 99999,
      taskTimeoutMinutes: 0,
      maxModelTurns: -5,
      batchMaxSteps: 1000,
      parallelReadUrls: 99,
      parallelReadConcurrency: 0,
    }),
    {
      maxToolCalls: 500,
      taskTimeoutMinutes: 1,
      maxModelTurns: 1,
      batchMaxSteps: 100,
      parallelReadUrls: 8,
      parallelReadConcurrency: 1,
    }
  );
  assert.deepEqual(normalizeLimits("not an object"), DEFAULT_LIMITS);
  assert.deepEqual(
    normalizeLimits({ maxToolCalls: "42", parallelReadUrls: 3.6 }),
    { ...DEFAULT_LIMITS, maxToolCalls: 42, parallelReadUrls: 4 }
  );
});

test("provider preferences reject unsafe paths and commands", () => {
  const normalized = normalizeProviderSettings({
    paths: {
      "claude-code": "C:\\Tools\\claude.exe",
      "bad id": "ignored",
      codex: "line\nbreak",
    },
    disabled: ["local", "bad id", "local"],
    custom: [
      {
        id: "my-agent",
        label: "My Agent",
        command: "C:\\Tools\\my-agent.exe",
        args: ["acp", "--stdio"],
      },
      {
        id: "../../escape",
        label: "Bad",
        command: "bad",
        args: [],
      },
      {
        id: "my-agent",
        label: "Duplicate",
        command: "dup",
        args: [],
      },
    ],
  });
  assert.deepEqual(normalized.paths, {
    "claude-code": "C:\\Tools\\claude.exe",
  });
  assert.deepEqual(normalized.disabled, ["local"]);
  assert.deepEqual(normalized.custom, [
    {
      id: "my-agent",
      label: "My Agent",
      command: "C:\\Tools\\my-agent.exe",
      args: ["acp", "--stdio"],
    },
  ]);
});

test("settings migration keeps old fields and fills new defaults", () => {
  const settings = normalizeAiSettings({
    engine: "codex",
    approvalMode: "auto",
    panelWidth: 420,
    models: {
      codex: "gpt-5.2-codex",
      local: "bad model name",
    },
    reasoning: { codex: "high", "bad id": "low" },
    limits: { maxToolCalls: 120 },
    providers: { disabled: ["cursor"] },
  });
  assert.equal(settings.version, 3);
  assert.equal(settings.engine, "codex");
  assert.equal(settings.approvalMode, "auto");
  assert.equal(settings.panelWidth, 420);
  assert.equal(settings.models.codex, "gpt-5.2-codex");
  assert.equal(settings.models.local, undefined);
  assert.deepEqual(settings.reasoning, { codex: "high" });
  assert.equal(settings.limits.maxToolCalls, 120);
  assert.equal(settings.limits.taskTimeoutMinutes, 15);
  assert.deepEqual(settings.providers.disabled, ["cursor"]);
  assert.deepEqual(settings.providers.paths, {});
  assert.deepEqual(settings.providers.custom, []);
  assert.equal(settings.voice.mode, "agent");
  assert.equal(settings.voice.inputMode, "push-to-talk");
  assert.equal(settings.voice.speechBackend, "local");
  assert.equal(settings.voice.consent, false);
});

test("voice settings validate endpoints, language, consent, and HUD position", () => {
  const settings = normalizeAiSettings({
    voice: {
      mode: "voice",
      inputMode: "hands-free",
      speechBackend: "local",
      localEndpoint: "http://127.0.0.1:8178/",
      language: "EN",
      consent: true,
      realtimeProvider: "gemini-live",
      realtimeModel: "gpt-realtime-2.1",
      livePageUpdates: true,
      hudPosition: { x: 0.8, y: 1.4 },
    },
  });
  assert.equal(settings.version, 3);
  assert.equal(settings.voice.mode, "voice");
  assert.equal(settings.voice.inputMode, "hands-free");
  assert.equal(settings.voice.localEndpoint, "http://127.0.0.1:8178");
  assert.equal(settings.voice.language, "en");
  assert.equal(settings.voice.consent, true);
  assert.equal(settings.voice.realtimeProvider, "gemini-live");
  assert.equal(settings.voice.hudPosition.x, 0.8);
  assert.equal(settings.voice.hudPosition.y, 1);

  const unsafe = normalizeAiSettings({
    voice: {
      mode: "desktop",
      inputMode: "always",
      localEndpoint: "https://api.example.com/v1",
      language: "en\nbad",
      consent: "yes",
      realtimeProvider: "unknown",
      realtimeModel: "bad model",
      hudPosition: { x: "nope", y: 1 },
    },
  });
  assert.equal(unsafe.voice.mode, "agent");
  assert.equal(unsafe.voice.inputMode, "push-to-talk");
  assert.equal(unsafe.voice.localEndpoint, "");
  assert.equal(unsafe.voice.language, "auto");
  assert.equal(unsafe.voice.consent, false);
  assert.equal(unsafe.voice.realtimeProvider, "off");
  assert.equal(unsafe.voice.realtimeModel, "");
  assert.equal(unsafe.voice.hudPosition, null);
});
