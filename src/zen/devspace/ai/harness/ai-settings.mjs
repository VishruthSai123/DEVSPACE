/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

import { existsSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";

export const SETTINGS_FILE = "settings.json";

// These are the user-visible task limits. The harness validates every value
// again, so a hand-edited settings file can never remove the hard ceilings.
export const LIMIT_DEFINITIONS = Object.freeze([
  {
    key: "maxToolCalls",
    label: "Browser tool calls",
    min: 1,
    max: 500,
    step: 1,
    default: 80,
    unit: "calls",
    description: "Maximum browser/MCP tool calls in one task.",
  },
  {
    key: "taskTimeoutMinutes",
    label: "Task time limit",
    min: 1,
    max: 180,
    step: 1,
    default: 15,
    unit: "min",
    description: "Wall-clock limit for one task.",
  },
  {
    key: "maxModelTurns",
    label: "Model turns",
    min: 1,
    max: 200,
    step: 1,
    default: 40,
    unit: "turns",
    description:
      "Provider turns or steps; passed to provider CLIs where supported.",
  },
  {
    key: "batchMaxSteps",
    label: "Batch steps",
    min: 1,
    max: 100,
    step: 1,
    default: 40,
    unit: "steps",
    description: "Maximum steps in one browser_act batch or saved Flow.",
  },
  {
    key: "parallelReadUrls",
    label: "Parallel URLs",
    min: 1,
    max: 8,
    step: 1,
    default: 4,
    unit: "URLs",
    description: "Maximum pages read by browser_parallel_read.",
  },
  {
    key: "parallelReadConcurrency",
    label: "Parallel workers",
    min: 1,
    max: 4,
    step: 1,
    default: 3,
    unit: "workers",
    description: "Concurrent background tabs used for a parallel read.",
  },
]);

export const DEFAULT_LIMITS = Object.freeze(
  Object.fromEntries(LIMIT_DEFINITIONS.map(limit => [limit.key, limit.default]))
);

const DEFAULT_SETTINGS = Object.freeze({
  version: 3,
  engine: "claude-code",
  approvalMode: "ask",
  panelWidth: 360,
  models: {},
  reasoning: {},
  limits: DEFAULT_LIMITS,
  providers: { paths: {}, disabled: [], custom: [] },
  voice: {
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
  },
});

const SAFE_PROVIDER_ID = /^[A-Za-z0-9][A-Za-z0-9._:-]{0,80}$/;
const SAFE_MODEL = /^[A-Za-z0-9._:/-]{1,120}$/;
const SAFE_REASONING = /^[A-Za-z0-9._-]{0,40}$/;
const SAFE_LANGUAGE = /^[A-Za-z0-9_-]{1,20}$/;
const VOICE_MODES = new Set(["agent", "voice"]);
const VOICE_INPUT_MODES = new Set(["push-to-talk", "hands-free"]);
const VOICE_BACKENDS = new Set(["local", "realtime"]);
const REALTIME_PROVIDERS = new Set(["off", "openai-realtime", "gemini-live"]);

function isLoopbackEndpoint(value) {
  const text = String(value || "").trim();
  if (!text || text.length > 500 || !isSafeText(text, 1, 500)) {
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
    if (
      !["localhost", "127.0.0.1", "[::1]", "::1"].includes(
        url.hostname.toLowerCase()
      )
    ) {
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

export function normalizeVoiceSettings(input = {}) {
  const source = input && typeof input === "object" ? input : {};
  let hudPosition = null;
  if (source.hudPosition && typeof source.hudPosition === "object") {
    const x = Number(source.hudPosition.x);
    const y = Number(source.hudPosition.y);
    if (Number.isFinite(x) && Number.isFinite(y)) {
      hudPosition = {
        x: Math.round(Math.max(0, Math.min(1, x)) * 10000) / 10000,
        y: Math.round(Math.max(0, Math.min(1, y)) * 10000) / 10000,
      };
    }
  }
  const language = String(source.language || "").trim();
  const realtimeModel = String(source.realtimeModel || "").trim();
  return {
    mode: VOICE_MODES.has(source.mode) ? source.mode : "agent",
    inputMode: VOICE_INPUT_MODES.has(source.inputMode)
      ? source.inputMode
      : "push-to-talk",
    speechBackend: VOICE_BACKENDS.has(source.speechBackend)
      ? source.speechBackend
      : "local",
    localEndpoint: isLoopbackEndpoint(source.localEndpoint),
    language:
      language.toLowerCase() === "auto" || SAFE_LANGUAGE.test(language)
        ? language.toLowerCase()
        : "auto",
    consent: source.consent === true,
    realtimeProvider: REALTIME_PROVIDERS.has(source.realtimeProvider)
      ? source.realtimeProvider
      : "off",
    realtimeModel:
      realtimeModel && SAFE_MODEL.test(realtimeModel) ? realtimeModel : "",
    livePageUpdates: source.livePageUpdates === true,
    hudPosition,
  };
}

function isSafeText(value, min, max) {
  const text = String(value ?? "");
  return (
    text.length >= min &&
    text.length <= max &&
    !text.includes("\u0000") &&
    !/[\r\n]/.test(text)
  );
}

function clamp(value, min, max, fallback) {
  const number = Math.round(Number(value));
  if (!Number.isFinite(number)) {
    return fallback;
  }
  return Math.max(min, Math.min(max, number));
}

export function normalizeLimits(input = {}) {
  const source = input && typeof input === "object" ? input : {};
  const limits = {};
  for (const definition of LIMIT_DEFINITIONS) {
    limits[definition.key] = clamp(
      source[definition.key],
      definition.min,
      definition.max,
      definition.default
    );
  }
  return limits;
}

export function normalizeReasoningMap(input = {}) {
  if (!input || typeof input !== "object" || Array.isArray(input)) {
    return {};
  }
  const reasoning = {};
  for (const [key, value] of Object.entries(input).slice(0, 40)) {
    if (
      SAFE_PROVIDER_ID.test(key) &&
      typeof value === "string" &&
      SAFE_REASONING.test(value)
    ) {
      reasoning[key] = value;
    }
  }
  return reasoning;
}

export function normalizeProviderSettings(input = {}) {
  const source = input && typeof input === "object" ? input : {};
  const paths = {};
  if (
    source.paths &&
    typeof source.paths === "object" &&
    !Array.isArray(source.paths)
  ) {
    for (const [key, value] of Object.entries(source.paths).slice(0, 40)) {
      if (
        SAFE_PROVIDER_ID.test(key) &&
        typeof value === "string" &&
        isSafeText(value, 1, 400)
      ) {
        paths[key] = value.trim();
      }
    }
  }
  const disabled = [];
  if (Array.isArray(source.disabled)) {
    for (const value of source.disabled.slice(0, 40)) {
      if (
        typeof value === "string" &&
        SAFE_PROVIDER_ID.test(value) &&
        !disabled.includes(value)
      ) {
        disabled.push(value);
      }
    }
  }
  const custom = [];
  if (Array.isArray(source.custom)) {
    for (const entry of source.custom.slice(0, 10)) {
      if (!entry || typeof entry !== "object") {
        continue;
      }
      const id = String(entry.id || "")
        .trim()
        .toLowerCase();
      const label = String(entry.label || "").trim();
      const command = String(entry.command || "").trim();
      const args = Array.isArray(entry.args)
        ? entry.args
            .slice(0, 20)
            .map(value => String(value))
            .filter(value => isSafeText(value, 0, 200))
        : [];
      if (
        !SAFE_PROVIDER_ID.test(id) ||
        !isSafeText(label, 1, 60) ||
        !isSafeText(command, 1, 400)
      ) {
        continue;
      }
      if (custom.some(item => item.id === id)) {
        continue;
      }
      custom.push({ id, label, command, args });
    }
  }
  return { paths, disabled, custom };
}

export function normalizeAiSettings(raw = {}) {
  const source = raw && typeof raw === "object" ? raw : {};
  const models = {};
  if (
    source.models &&
    typeof source.models === "object" &&
    !Array.isArray(source.models)
  ) {
    for (const [key, value] of Object.entries(source.models).slice(0, 40)) {
      if (
        SAFE_PROVIDER_ID.test(key) &&
        typeof value === "string" &&
        (!value || SAFE_MODEL.test(value))
      ) {
        models[key] = value;
      }
    }
  }
  return {
    ...DEFAULT_SETTINGS,
    engine:
      typeof source.engine === "string" && source.engine.length <= 80
        ? source.engine
        : DEFAULT_SETTINGS.engine,
    approvalMode: ["ask", "auto", "readonly"].includes(source.approvalMode)
      ? source.approvalMode
      : DEFAULT_SETTINGS.approvalMode,
    panelWidth: clamp(source.panelWidth, 320, 560, 360),
    models,
    reasoning: normalizeReasoningMap(source.reasoning),
    limits: normalizeLimits(source.limits),
    providers: normalizeProviderSettings(source.providers),
    voice: normalizeVoiceSettings(source.voice),
  };
}

export function readAiSettings(dataDir) {
  try {
    const path = join(dataDir, SETTINGS_FILE);
    if (!existsSync(path)) {
      return normalizeAiSettings({});
    }
    return normalizeAiSettings(JSON.parse(readFileSync(path, "utf8")));
  } catch {
    return normalizeAiSettings({});
  }
}

export function aiSettingsMtime(dataDir) {
  try {
    return statSync(join(dataDir, SETTINGS_FILE)).mtimeMs;
  } catch {
    return 0;
  }
}
