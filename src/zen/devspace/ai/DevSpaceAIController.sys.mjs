/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

import { DevSpaceAIBridge } from "resource:///modules/zen/devspace/ai/DevSpaceAIBridge.sys.mjs";
import { DevSpaceAIHarness } from "resource:///modules/zen/devspace/ai/DevSpaceAIHarness.sys.mjs";
import { DevSpaceAIPanel } from "resource:///modules/zen/devspace/ai/DevSpaceAIPanel.sys.mjs";
import { DevSpaceVoiceController } from "resource:///modules/zen/devspace/ai/voice/DevSpaceVoiceController.sys.mjs";

const SETTINGS_FILE = "settings.json";
const SETTINGS_VERSION = 3;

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

const AI_PANEL_MIN_WIDTH = 320;
const AI_PANEL_DEFAULT_WIDTH = 360;
const AI_PANEL_MAX_WIDTH = 560;
const AI_MIN_VIEWPORT_WIDTH = 480;
const AI_PANEL_GAP_MIN = 8;
const AI_TRANSITION_FALLBACK_MS = 260;

const DEFAULT_LIMITS = Object.freeze({
  maxToolCalls: 80,
  taskTimeoutMinutes: 15,
  maxModelTurns: 40,
  batchMaxSteps: 40,
  parallelReadUrls: 4,
  parallelReadConcurrency: 3,
});

const LIMIT_BOUNDS = Object.freeze({
  maxToolCalls: { min: 1, max: 500 },
  taskTimeoutMinutes: { min: 1, max: 180 },
  maxModelTurns: { min: 1, max: 200 },
  batchMaxSteps: { min: 1, max: 100 },
  parallelReadUrls: { min: 1, max: 8 },
  parallelReadConcurrency: { min: 1, max: 4 },
});

const SAFE_PROVIDER_ID = /^[A-Za-z0-9][A-Za-z0-9._:-]{0,80}$/;
const SAFE_MODEL = /^[A-Za-z0-9._:/-]{1,120}$/;
const SAFE_REASONING = /^[A-Za-z0-9._-]{0,40}$/;
const SAFE_LANGUAGE = /^[A-Za-z0-9_-]{1,20}$/;

function normalizeLoopbackEndpoint(value) {
  const text = String(value || "").trim();
  if (!text || text.length > 500 || hasUnsafeLineChars(text)) {
    return "";
  }
  try {
    const url = new URL(text);
    if (!["http:", "https:"].includes(url.protocol)) {
      return "";
    }
    if (url.username || url.password || url.hash || url.pathname.length > 300) {
      return "";
    }
    if (
      !["localhost", "127.0.0.1", "[::1]", "::1"].includes(
        url.hostname.toLowerCase()
      )
    ) {
      return "";
    }
    return `${url.origin}${url.pathname.replace(/\/+$/, "")}`;
  } catch {
    return "";
  }
}

function normalizeVoicePreferences(input = {}) {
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
  const language = String(source.language || "")
    .trim()
    .toLowerCase();
  const realtimeModel = String(source.realtimeModel || "").trim();
  return {
    mode: source.mode === "voice" ? "voice" : "agent",
    inputMode:
      source.inputMode === "hands-free" ? "hands-free" : "push-to-talk",
    speechBackend: source.speechBackend === "realtime" ? "realtime" : "local",
    localEndpoint: normalizeLoopbackEndpoint(source.localEndpoint),
    language:
      language === "auto" || SAFE_LANGUAGE.test(language) ? language : "auto",
    consent: source.consent === true,
    realtimeProvider: ["openai-realtime", "gemini-live"].includes(
      source.realtimeProvider
    )
      ? source.realtimeProvider
      : "off",
    realtimeModel:
      realtimeModel && SAFE_MODEL.test(realtimeModel) ? realtimeModel : "",
    livePageUpdates: source.livePageUpdates === true,
    hudPosition,
  };
}

function cloneVoicePreferences(value = {}) {
  const source = { ...DEFAULT_VOICE_SETTINGS, ...value };
  return {
    ...source,
    hudPosition: source.hudPosition ? { ...source.hudPosition } : null,
  };
}

function hasUnsafeLineChars(value) {
  return (
    String(value || "").includes("\u0000") || /[\r\n]/.test(String(value || ""))
  );
}

function clampLimit(key, value) {
  const bounds = LIMIT_BOUNDS[key];
  if (!bounds) {
    return null;
  }
  const number = Math.round(Number(value));
  if (!Number.isFinite(number)) {
    return DEFAULT_LIMITS[key];
  }
  return Math.max(bounds.min, Math.min(bounds.max, number));
}

function normalizeLimits(input = {}) {
  const source = input && typeof input === "object" ? input : {};
  const limits = {};
  for (const key of Object.keys(DEFAULT_LIMITS)) {
    limits[key] = clampLimit(key, source[key] ?? DEFAULT_LIMITS[key]);
  }
  return limits;
}

function normalizeReasoning(input = {}) {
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

function normalizeProviderPreferences(input = {}) {
  const source = input && typeof input === "object" ? input : {};
  const paths = {};
  const rawPaths =
    source.paths &&
    typeof source.paths === "object" &&
    !Array.isArray(source.paths)
      ? source.paths
      : {};
  for (const [key, value] of Object.entries(rawPaths).slice(0, 40)) {
    if (
      SAFE_PROVIDER_ID.test(key) &&
      typeof value === "string" &&
      value.length <= 400 &&
      !hasUnsafeLineChars(value)
    ) {
      paths[key] = value.trim();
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
            .filter(value => value.length <= 200 && !hasUnsafeLineChars(value))
        : [];
      if (
        !SAFE_PROVIDER_ID.test(id) ||
        !label ||
        label.length > 60 ||
        !command ||
        command.length > 400 ||
        hasUnsafeLineChars(command) ||
        custom.some(item => item.id === id)
      ) {
        continue;
      }
      custom.push({ id, label, command, args });
    }
  }
  return { paths, disabled, custom };
}

function splitCommandLine(value) {
  const text = String(value || "").trim();
  if (!text) {
    return [];
  }
  const parts = [];
  let current = "";
  let quote = "";
  for (let index = 0; index < text.length; index++) {
    const char = text[index];
    if (quote) {
      if (char === quote) {
        quote = "";
      } else if (char === "\\" && text[index + 1] === quote) {
        current += quote;
        index++;
      } else {
        current += char;
      }
    } else if (char === '"' || char === "'") {
      quote = char;
    } else if (/\s/.test(char)) {
      if (current) {
        parts.push(current);
        current = "";
      }
    } else {
      current += char;
    }
  }
  if (current) {
    parts.push(current);
  }
  return parts;
}

function normalizeOrigin(value) {
  try {
    const url = new URL(String(value || "").trim());
    if (url.protocol === "http:" || url.protocol === "https:") {
      return url.origin;
    }
  } catch {
    // Not a URL.
  }
  return "";
}

export class DevSpaceAIController {
  #window;
  #host;
  #panel = null;
  #harness = null;
  #bridge = null;
  #projectActivity = new Map();
  #settings = {
    version: SETTINGS_VERSION,
    engine: "claude-code",
    approvalMode: "ask",
    panelWidth: 360,
    sitePolicies: [],
    models: {},
    reasoning: {},
    limits: { ...DEFAULT_LIMITS },
    providers: { paths: {}, disabled: [], custom: [] },
    voice: { ...DEFAULT_VOICE_SETTINGS },
  };
  #context = null;
  #voice = null;
  #voiceStatus = null;
  #busy = false;
  #activeTaskId = null;
  #destroyed = false;
  #windowResizeHandler = null;
  #box = null;
  #splitter = null;
  #open = false;
  #mode = "closed";
  #transitionTimer = 0;
  #transitionToken = 0;
  #transitionEndHandler = null;
  #previousFocus = null;
  #resizeState = null;
  #resizeFrame = 0;
  #focusTimer = 0;
  #splitterAbort = null;
  #history = [];
  #settingsSaveQueue = Promise.resolve();
  #eventHandlers = {
    context: event => {
      this.#activeTaskId = event.taskId ?? null;
    },
    status: event => this.#handleStatusEvent(event),
    assistant: event =>
      this.#panel?.addMessage({ role: "assistant", text: event.text }),
    assistant_delta: event => this.#panel?.appendAssistantDelta(event.text),
    tool: event =>
      this.#panel?.addTool({
        id: event.id,
        name: event.name,
        input: event.input,
      }),
    tool_result: event =>
      this.#panel?.updateTool(event.id, {
        status: event.ok ? "done" : "failed",
        summary: event.summary,
      }),
    approval: event => {
      if (!this.#busy) {
        return;
      }
      this.open();
      this.#panel?.addApproval(event);
      this.#panel?.setStatus("waiting", "Waiting for approval");
      this.#voice?.notifyTaskStatus("waiting");
    },
    approval_resolved: event => {
      this.#panel?.resolveApproval(event.id);
      if (event.decision === "allow_domain" && event.domain) {
        this.addSitePolicy(event.domain, "allow", "persistent").catch(() => {});
      }
    },
    handoff: event => {
      if (!this.#busy) {
        return;
      }
      const status = event.status || "requested";
      if (status === "returned") {
        this.#panel?.setHandoff(null);
        this.#panel?.setStatus("working", "Working");
        this.#voice?.notifyTaskStatus("working");
        return;
      }
      if (status === "cancelled") {
        this.#panel?.setHandoff(null);
        return;
      }
      this.open();
      this.#voice?.notifyTaskStatus("handoff");
      this.#panel?.setHandoff({
        ...event,
        status,
      });
      this.#panel?.setStatus(
        status === "taken" ? "paused" : "waiting",
        status === "taken" ? "You have control" : "Human step needed"
      );
      if (status === "taken") {
        this.#clearAgentHighlight();
        this.#window.gBrowser?.selectedBrowser?.focus();
        this.#window.focus?.();
      }
    },
    receipt: () => {
      this.#projectActivity.clear();
      this.#host?.onAIActivityChanged?.();
      this.refreshReceipts();
    },
    flows: () => {
      this.#projectActivity.clear();
      this.#host?.onAIActivityChanged?.();
      this.refreshFlows();
    },
    plan: event => this.#panel?.setPlan(event.entries ?? []),
    notice: event =>
      this.#panel?.addMessage({ role: "assistant", text: event.message }),
    error: event => {
      this.#busy = false;
      this.#panel?.finishAssistantStream();
      this.#panel?.setBusy(false);
      this.#panel?.setStatus("idle", "Needs attention");
      this.#panel?.addError(event.message, event.hint);
      this.#voice?.notifyTaskStatus("error", event.message);
    },
    done: event => {
      this.#busy = false;
      this.#panel?.finishAssistantStream();
      this.#panel?.setBusy(false);
      this.#panel?.setStatus("idle", "Ready");
      this.#panel?.addDone(event);
      this.#voice?.notifyTaskStatus("done");
      this.refreshHealth();
    },
    task_finished: () => {
      this.#activeTaskId = null;
      this.#busy = false;
      this.#clearAgentHighlight();
      this.#bridge?.setTaskTab(null);
      this.#panel?.finishAssistantStream();
      this.#panel?.setHandoff(null);
      this.#panel?.setBusy(false);
      this.#panel?.setStatus("idle", "Ready");
      this.#voice?.notifyTaskStatus("idle");
      this.refreshHealth();
      this.refreshHistory();
      this.refreshReceipts();
      this.refreshCheckpoints();
      this.refreshFlows();
      this.#projectActivity.clear();
      this.#host?.onAIActivityChanged?.();
    },
  };

  constructor(window, host) {
    this.#window = window;
    this.#host = host;
  }

  get panel() {
    return this.#panel;
  }

  get busy() {
    return this.#busy;
  }

  get dataDir() {
    return PathUtils.join(PathUtils.profileDir, "devspace", "ai");
  }

  get sitePolicies() {
    return this.#settings.sitePolicies.map(policy => ({ ...policy }));
  }

  get settings() {
    return {
      version: this.#settings.version,
      engine: this.#settings.engine,
      approvalMode: this.#settings.approvalMode,
      models: { ...this.#settings.models },
      reasoning: { ...this.#settings.reasoning },
      limits: { ...this.#settings.limits },
      providers: {
        paths: { ...this.#settings.providers.paths },
        disabled: [...this.#settings.providers.disabled],
        custom: this.#settings.providers.custom.map(item => ({
          ...item,
          args: [...item.args],
        })),
      },
      voice: cloneVoicePreferences(this.#settings.voice),
    };
  }

  get voice() {
    return this.#voice;
  }

  get limits() {
    return { ...this.#settings.limits };
  }

  get harnessRunning() {
    return !!this.#harness?.running;
  }

  getProjectActivity(projectId) {
    const entry = this.#projectActivity.get(String(projectId || ""));
    return entry ? { ...entry } : null;
  }

  requestProjectActivity(projectId) {
    const id = String(projectId || "");
    if (!id || !this.#harness?.running) {
      return;
    }
    const cached = this.#projectActivity.get(id);
    if (cached && (cached.loading || Date.now() - cached.at < 15000)) {
      return;
    }
    this.#projectActivity.set(id, {
      at: cached?.at || 0,
      loading: true,
      receipts: cached?.receipts || [],
      flowsCount: cached?.flowsCount || 0,
    });
    Promise.all([
      this.#harness
        .request(`/receipts?limit=8&projectId=${encodeURIComponent(id)}`)
        .catch(() => ({ receipts: [] })),
      this.#harness
        .request(`/flows?projectId=${encodeURIComponent(id)}`)
        .catch(() => ({ flows: [] })),
    ])
      .then(([receiptsData, flowsData]) => {
        const receipts = Array.isArray(receiptsData.receipts)
          ? receiptsData.receipts.slice(0, 3)
          : [];
        const flows = Array.isArray(flowsData.flows) ? flowsData.flows : [];
        this.#projectActivity.set(id, {
          at: Date.now(),
          loading: false,
          receipts,
          flowsCount: flows.length,
        });
        this.#host?.onAIActivityChanged?.();
      })
      .catch(() => {
        this.#projectActivity.set(id, {
          at: Date.now(),
          loading: false,
          receipts: [],
          flowsCount: 0,
        });
      });
  }

  #clearAgentHighlight() {
    this.#bridge?.clearHighlight?.().catch(() => {});
  }

  async init() {
    const doc = this.#window.document;
    const host = doc.getElementById("devspace-ai-host");
    const box = doc.getElementById("devspace-ai-box");
    const splitter = doc.getElementById("devspace-ai-splitter");
    if (!host || !box || !splitter) {
      throw new Error("DEVSPACE AI could not find the native sidebar host.");
    }
    await this.#loadSettings();
    this.#box = box;
    this.#splitter = splitter;
    this.#bindSplitter();
    this.#bridge = new DevSpaceAIBridge(this.#window, this.#host);
    this.#panel = new DevSpaceAIPanel(doc, {
      onOpen: () =>
        this.#ensureHarness().catch(error => {
          this.#panel?.addError(
            error.message || String(error),
            "The local harness is separate from your provider account. It only runs on this computer."
          );
          this.#panel?.setStatus("idle", "Harness stopped");
        }),
      onClose: () => this.#handlePanelClosed(),
      onRequestClose: () => this.close(),
      onSend: prompt => this.startTask(prompt),
      onStop: () => this.#handleUserStop(),
      onTakeOver: () => this.takeOver(),
      onNewTask: () => this.#newTask(),
      onApproval: (id, decision) => this.approve(id, decision),
      onRefreshContext: () => this.refreshContext(),
      onRefreshEngines: () => this.refreshHealth(true),
      onEngineChange: engine => this.#setEngine(engine),
      onModeChange: mode => this.#setMode(mode),
      onOpenDataFolder: () => this.#openDataFolder(),
      onAddSitePolicy: (origin, decision, scope) =>
        this.addSitePolicy(origin, decision, scope),
      onRemoveSitePolicy: origin => this.removeSitePolicy(origin),
      onAddDomain: domain => this.addAllowedDomain(domain),
      onRemoveDomain: domain => this.removeAllowedDomain(domain),
      onRefreshAudit: () => this.refreshAudit(),
      onExportAudit: () => this.exportAudit(),
      onClearAudit: () => this.clearAudit(),
      onModelChange: model => this.#setModel(model),
      onRefreshHistory: () => this.refreshHistory(),
      onClearHistory: () => this.clearHistory(),
      onResumeTask: id => this.resumeTask(id),
      onHandoffAction: decision => this.respondHandoff(decision),
      onRefreshReceipts: () => this.refreshReceipts(),
      onRefreshCheckpoints: () => this.refreshCheckpoints(),
      onOpenReceipt: id => this.openReceipt(id),
      onResumeCheckpoint: id => this.resumeCheckpoint(id),
      onRefreshFlows: () => this.refreshFlows(),
      onOpenFlow: id => this.openFlow(id),
      onRunFlow: id => this.runFlow(id),
      onExportFlow: id => this.exportFlow(id),
      onDeleteFlow: id => this.deleteFlow(id),
      onSaveFlow: (id, json) => this.saveFlow(id, json),
      onCreateFlowFromReceipt: (taskId, batchId) =>
        this.createFlowFromReceipt(taskId, batchId),
      onImportFlow: text => this.importFlow(text),
      onSearchMemory: query => this.searchMemory(query),
      onExportMemory: () => this.exportMemory(),
      onDeleteMemory: () => this.deleteMemory(),
      onSaveLimits: limits => this.saveLimits(limits),
      onResetLimits: () => this.resetLimits(),
      onSaveProviderPath: (path, engine) => this.saveProviderPath(path, engine),
      onClearProviderPath: engine => this.saveProviderPath("", engine),
      onToggleProviderDisabled: (disabled, engine) =>
        this.setProviderDisabled(disabled, engine),
      onSaveReasoning: (level, engine) => this.saveReasoning(level, engine),
      onSaveModel: (model, engine) => this.saveModel(model, engine),
      onCopyText: text => this.copyText(text),
      onAddCustomEngine: entry => this.addCustomEngine(entry),
      onRemoveCustomEngine: id => this.removeCustomEngine(id),
      onOpenSetupDocs: url => this.openSetupDocs(url),
      onVoiceModeChange: mode => this.#setVoiceMode(mode),
      onVoiceToggle: () => this.#voice?.toggleListening(),
      onSaveVoiceSettings: patch => this.saveVoiceSettings(patch),
    });
    this.#panel.mount(host);
    this.#panel.setMode(this.#settings.approvalMode);
    this.#panel.setEngine(this.#settings.engine);
    this.#panel.setModel(this.#settings.models[this.#settings.engine] || "");
    this.#panel.setSitePolicies(this.#settings.sitePolicies);
    this.#panel.setSettings(this.settings);
    this.#panel.setHarness("stopped");
    this.#panel.setContext(this.#host.getAIContext?.() ?? null);
    this.#voice = this.#createVoiceController();
    this.#voice.init();
    this.#panel.setVoiceMode(this.#settings.voice.mode);
    this.#panel.setVoiceState(this.#voice.snapshot);
    this.#windowResizeHandler = () => {
      this.#syncSidebarMode();
      this.#voice?.layoutChanged();
    };
    this.#window.addEventListener("resize", this.#windowResizeHandler);
    this.#syncSidebarMode();
    this.#applyWidth();
    this.#host?.onAIStateChange?.(this.#open);
  }

  #createVoiceController() {
    return new DevSpaceVoiceController(this.#window, {
      getSettings: () => this.settings.voice,
      ensureHarness: () => this.#ensureHarness(),
      prepareSpeech: async () => {
        const harness = await this.#ensureHarness();
        const health = await harness.request("/health");
        this.#applyVoiceHealth(health);
        if (!health.voice?.configured || !health.voice?.ready) {
          this.open();
          this.#panel?.setView("settings");
          throw new Error(
            health.voice?.error ||
              "Configure local Whisper in AI settings before using voice."
          );
        }
        return health;
      },
      transcribeAudio: async (wav, { signal, language } = {}) => {
        const harness = await this.#ensureHarness();
        return harness.requestRaw(
          `/voice/transcribe?language=${encodeURIComponent(language || "auto")}`,
          {
            method: "POST",
            body: wav,
            headers: { "Content-Type": "audio/wav" },
            signal,
          }
        );
      },
      onTranscript: async (text, meta) =>
        this.#startVoiceTaskFromTranscript(text, meta),
      onInterruptTask: async () => {
        if (this.#busy || this.#activeTaskId) {
          await this.stopTask();
        }
      },
      onStopTask: async () => {
        await this.stopTask();
      },
      onVoiceError: message => {
        this.open();
        this.#panel?.setStatus("idle", "Needs attention");
        this.#panel?.addError(message);
      },
      onConsentRequired: () => {
        this.open();
        this.#panel?.setView("settings");
        this.#panel?.setStatus("idle", "Allow microphone in Voice settings");
      },
      onOpenPanel: () => this.open(),
      onRequestVoiceMode: () => this.#setVoiceMode("voice"),
      onPositionChange: position => {
        this.#settings.voice.hudPosition = position;
        this.#saveSettings();
      },
      onStateChange: snapshot => this.#panel?.setVoiceState(snapshot),
      isTaskActive: () => this.#busy,
    });
  }

  #applyVoiceHealth(health) {
    this.#voiceStatus = health?.voice || null;
    this.#voice?.setSpeechStatus(health?.voice || null);
    this.#panel?.setVoiceState(
      this.#voice?.snapshot || {
        mode: this.#settings.voice.mode,
        state: this.#settings.voice.mode === "voice" ? "idle" : "off",
        speech: this.#voiceStatus,
      }
    );
  }

  async #setVoiceMode(mode) {
    if (!["agent", "voice"].includes(mode)) {
      return;
    }
    const previous = this.#settings.voice.mode;
    this.#settings.voice = normalizeVoicePreferences({
      ...this.#settings.voice,
      mode,
    });
    this.#panel?.setVoiceMode(this.#settings.voice.mode);
    this.#voice?.setSettings(this.settings.voice);
    this.#panel?.setVoiceState(this.#voice?.snapshot);
    if (previous !== mode) {
      await this.#saveSettings();
    }
    this.#voice?.layoutChanged();
  }

  async saveVoiceSettings(patch = {}) {
    const rawEndpoint = String(patch.localEndpoint ?? "").trim();
    if (rawEndpoint && !normalizeLoopbackEndpoint(rawEndpoint)) {
      this.#panel?.addError(
        "The local Whisper endpoint must be a loopback HTTP URL such as http://127.0.0.1:8178."
      );
      return null;
    }
    this.#settings.voice = normalizeVoicePreferences({
      ...this.#settings.voice,
      ...(patch && typeof patch === "object" ? patch : {}),
    });
    this.#panel?.setSettings(this.settings);
    this.#voice?.setSettings(this.settings.voice);
    this.#panel?.setVoiceMode(this.#settings.voice.mode);
    this.#panel?.setVoiceState(this.#voice?.snapshot);
    await this.#saveSettings();
    const health = await this.refreshHealth(true);
    this.#applyVoiceHealth(health);
    this.#panel?.setStatus("idle", "Voice settings saved");
    return cloneVoicePreferences(this.#settings.voice);
  }

  destroy() {
    this.#destroyed = true;
    if (this.#windowResizeHandler) {
      this.#window.removeEventListener("resize", this.#windowResizeHandler);
      this.#windowResizeHandler = null;
    }
    if (this.#transitionTimer) {
      this.#window.clearTimeout(this.#transitionTimer);
      this.#transitionTimer = 0;
    }
    if (this.#transitionEndHandler) {
      this.#box?.removeEventListener(
        "transitionend",
        this.#transitionEndHandler
      );
      this.#transitionEndHandler = null;
    }
    if (this.#focusTimer) {
      this.#window.clearTimeout(this.#focusTimer);
      this.#focusTimer = 0;
    }
    if (this.#resizeFrame) {
      this.#window.cancelAnimationFrame(this.#resizeFrame);
      this.#resizeFrame = 0;
    }
    this.#splitterAbort?.abort();
    this.#splitterAbort = null;
    this.#voice?.destroy();
    this.#voice = null;
    this.#harness?.stop().catch(() => {});
    this.#harness = null;
    this.#panel?.destroy?.();
    this.#panel = null;
    this.#bridge = null;
    this.#box = null;
    this.#splitter = null;
  }

  open() {
    if (this.#destroyed || this.#open) {
      return;
    }
    if (!this.#box || !this.#splitter || !this.#panel) {
      return;
    }
    this.#previousFocus = this.#window.document.activeElement;
    this.#open = true;
    this.#host?.onAIStateChange?.(true);
    this.#panel.open();
    this.#syncSidebarMode();
    this.#applyWidth();
    this.#beginTransition();
    this.#box.getBoundingClientRect();
    this.#window.requestAnimationFrame(() => {
      if (this.#open) {
        this.#box?.classList.remove("is-collapsed");
      }
    });
    this.#scheduleComposerFocus();
    this.refreshContext();
  }

  close() {
    if (!this.#open) {
      return;
    }
    this.#open = false;
    this.#host?.onAIStateChange?.(false);
    if (this.#focusTimer) {
      this.#window.clearTimeout(this.#focusTimer);
      this.#focusTimer = 0;
    }
    this.#beginTransition(() => this.#finishClose());
    this.#box.getBoundingClientRect();
    this.#box.classList.add("is-collapsed");
    this.#splitter.collapsed = true;
    this.#returnFocus();
  }

  #finishClose() {
    if (this.#open) {
      return;
    }
    this.#panel?.close();
    this.#applyMode("closed");
  }

  #handlePanelClosed() {
    if (this.#busy) {
      this.stopTask();
    }
  }

  async #handleUserStop() {
    if (this.#voice?.mode === "voice" && this.#voice.listening) {
      await this.#voice.stopAll({ reason: "panel-stop" });
      return;
    }
    await this.stopTask();
  }

  toggle() {
    if (this.#open) {
      this.close();
    } else {
      this.open();
    }
  }

  setContext(context) {
    this.#context = context;
    this.#panel?.setContext(context);
  }

  refreshContext() {
    const context = this.#host.getAIContext?.();
    if (context) {
      this.setContext(context);
    }
  }

  async #ensureHarness() {
    if (this.#destroyed) {
      throw new Error("The AI panel is no longer available.");
    }
    if (this.#harness?.running) {
      return this.#harness;
    }
    this.#panel?.setHarness("starting");
    this.#harness = new DevSpaceAIHarness(this.#window, this.dataDir, {
      onExit: stderr => this.#onHarnessExit(stderr),
    });
    try {
      await this.#harness.start(this.#bridge);
      this.#panel?.setHarness("running");
      this.#harness
        .connectEvents(
          event => this.#onEvent(event),
          error => {
            if (this.#harness?.running) {
              console.error("DEVSPACE AI event stream:", error);
            }
          }
        )
        .catch(error => console.error("DEVSPACE AI event stream:", error));
      await this.refreshHealth();
      this.#host?.onAIActivityChanged?.();
      return this.#harness;
    } catch (error) {
      this.#panel?.setHarness("stopped");
      throw error;
    }
  }

  async refreshHealth(force = false) {
    if (!this.#harness?.running) {
      this.#panel?.setHealth(null);
      return null;
    }
    try {
      const health = await this.#harness.request(
        `/health${force ? "?refresh=1" : ""}`
      );
      this.#panel?.setHealth(health);
      this.#applyVoiceHealth(health);
      const engine = this.#panel?.engine;
      if (engine) {
        this.#settings.engine = engine;
        this.#panel?.setSettings(this.settings);
      }
      return health;
    } catch (error) {
      this.#panel?.addError(
        error.message || String(error),
        "The local harness did not answer. Try closing and reopening the AI panel."
      );
      return null;
    }
  }

  async #requestTask(
    prompt,
    { inputMode = "text", route = "", turnId = "" } = {}
  ) {
    this.refreshContext();
    const context = this.#context;
    if (!context?.tabId) {
      const error = new Error(
        "Open a normal web page before starting an AI task."
      );
      error.hint = "The agent operates on the current tab only.";
      throw error;
    }
    this.#busy = true;
    this.#panel?.setBusy(true);
    this.#panel?.setStatus("working", "Working");
    try {
      const harness = await this.#ensureHarness();
      this.#bridge.setTaskTab(context.tabId);
      const engine = this.#panel?.engine || this.#settings.engine;
      const body = {
        prompt,
        engine,
        approvalMode: this.#settings.approvalMode,
        targetTabId: context.tabId,
        targetUrl: context.tabUrl,
        targetTitle: context.tabTitle,
        projectName: context.projectName,
        projectId: context.projectId,
        sitePolicies: this.sitePolicies,
        model: this.#panel?.model || "",
        reasoningEffort: this.#settings.reasoning[engine] || "",
        limits: { ...this.#settings.limits },
      };
      if (inputMode === "voice") {
        body.inputMode = "voice";
        body.voiceRoute = route || "local";
        body.voiceTurnId = turnId;
      }
      await harness.request(inputMode === "voice" ? "/voice/turn" : "/task", {
        method: "POST",
        body,
      });
    } catch (error) {
      this.#busy = false;
      this.#panel?.setBusy(false);
      this.#panel?.setStatus("idle", "Ready");
      throw error;
    }
  }

  async startTask(prompt) {
    if (this.#busy) {
      return;
    }
    try {
      await this.#requestTask(prompt);
    } catch (error) {
      this.#panel?.addError(error.message || String(error), error.hint);
    }
  }

  async #startVoiceTaskFromTranscript(text, meta = {}) {
    if (this.#busy) {
      await this.stopTask();
    }
    this.#panel?.setView("chat");
    this.#panel?.addMessage({ role: "user", text, inputMode: "voice" });
    await this.#requestTask(text, {
      inputMode: "voice",
      route: meta.route || "local",
      turnId: meta.turnId || "",
    });
  }

  async stopTask() {
    if (!this.#harness?.running) {
      return;
    }
    try {
      await this.#harness.request("/stop", { method: "POST" });
    } catch {
      // The harness may have already stopped.
    }
    this.#busy = false;
    this.#clearAgentHighlight();
    this.#bridge?.setTaskTab(null);
    this.#panel?.setBusy(false);
    this.#panel?.setStatus("idle", "Stopped");
    this.#panel?.setHarness("running");
  }

  async takeOver() {
    this.#voice?.pauseForSafety();
    if (this.#panel?.handoff) {
      await this.respondHandoff(
        this.#panel.handoff.status === "taken" ? "hand_back" : "take_over"
      );
      return;
    }
    if (this.#harness?.running) {
      try {
        await this.#harness.request("/stop", { method: "POST" });
      } catch {
        // The harness may have already stopped.
      }
    }
    this.#busy = false;
    this.#clearAgentHighlight();
    this.#bridge?.setTaskTab(null);
    this.#panel?.finishAssistantStream();
    this.#panel?.setBusy(false);
    this.#panel?.setStatus("idle", "You have control");
    this.#panel?.addMessage({
      role: "assistant",
      text: "You have control. The agent stopped and the page is ready for you to use. Start a new task whenever you want.",
    });
    this.#window.gBrowser?.selectedBrowser?.focus();
    this.#window.focus?.();
    if (this.#box?.classList.contains("is-overlay")) {
      this.close();
    }
  }

  async respondHandoff(decision) {
    const handoff = this.#panel?.handoff;
    if (!handoff?.id || !this.#harness?.running) {
      return;
    }
    try {
      await this.#harness.request("/handoff", {
        method: "POST",
        body: { id: handoff.id, decision },
      });
      if (decision === "take_over") {
        this.#panel?.setHandoff({ ...handoff, status: "taken" });
        this.#panel?.setStatus("paused", "You have control");
        this.#clearAgentHighlight();
        this.#window.gBrowser?.selectedBrowser?.focus();
        this.#window.focus?.();
      } else if (decision === "hand_back") {
        this.#panel?.setHandoff(null);
        this.#panel?.setStatus("working", "Working");
      } else {
        await this.stopTask();
        this.#panel?.setHandoff(null);
      }
    } catch (error) {
      this.#panel?.addError(error.message || String(error));
    }
  }

  async approve(id, decision) {
    if (!this.#harness?.running) {
      return;
    }
    try {
      await this.#harness.request("/approval", {
        method: "POST",
        body: { id, decision },
      });
      this.#panel?.resolveApproval(id);
      this.#panel?.setStatus("working", "Working");
    } catch (error) {
      this.#panel?.addError(error.message || String(error));
    }
  }

  async #newTask() {
    if (this.#busy) {
      await this.stopTask();
    }
    this.#clearAgentHighlight();
    this.#panel?.setHandoff(null);
    this.#bridge?.setTaskTab(null);
    this.#busy = false;
    this.#panel?.setBusy(false);
    this.#panel?.setStatus("idle", "Ready");
  }

  async #onHarnessExit(stderr) {
    this.#busy = false;
    this.#clearAgentHighlight();
    this.#bridge?.setTaskTab(null);
    this.#panel?.setBusy(false);
    this.#panel?.setHarness("stopped");
    this.#panel?.setStatus("idle", "Harness stopped");
    this.#panel?.addError(
      "The local AI harness stopped unexpectedly.",
      stderr?.trim().slice(-1200) || null
    );
  }

  #onEvent(event) {
    if (
      event.type !== "context" &&
      event.taskId &&
      event.taskId !== this.#activeTaskId
    ) {
      return;
    }
    this.#eventHandlers[event.type]?.(event);
  }

  #handleStatusEvent(event) {
    if (event.state === "working") {
      if (!this.#busy) {
        return;
      }
      this.#panel?.setStatus("working", "Working");
      this.#panel?.setBusy(true);
      return;
    }
    if (event.state === "idle") {
      this.#panel?.setStatus("idle", "Ready");
      this.#panel?.setBusy(false);
      this.#busy = false;
    }
  }

  #setEngine(engine) {
    if (this.#panel) {
      this.#settings.models[this.#settings.engine] = this.#panel.model || "";
    }
    this.#settings.engine = engine;
    this.#panel?.setEngine(engine);
    this.#panel?.setModel(this.#settings.models[engine] || "");
    this.#panel?.setSettingsProvider(engine);
    this.#panel?.setSettings(this.settings);
    this.#saveSettings();
  }

  #setMode(mode) {
    this.#settings.approvalMode = mode;
    this.#panel?.setMode(mode);
    this.#saveSettings();
    if (this.#busy && this.#harness?.running) {
      this.#harness
        .request("/mode", {
          method: "POST",
          body: { approvalMode: mode },
        })
        .catch(error => console.error("DEVSPACE AI mode update:", error));
    }
  }

  #availableContentWidth() {
    const wrapper = this.#window.document.getElementById(
      "zen-appcontent-wrapper"
    );
    const rect = wrapper?.getBoundingClientRect();
    return rect && rect.width > 0 ? rect.width : this.#window.innerWidth;
  }

  #paneGap() {
    const root = this.#window.document.documentElement;
    const raw = this.#window
      .getComputedStyle(root)
      .getPropertyValue("--zen-element-separation");
    const parsed = parseFloat(raw);
    return Math.max(AI_PANEL_GAP_MIN, Number.isFinite(parsed) ? parsed : 0);
  }

  #clampSavedWidth(width) {
    return Math.max(
      AI_PANEL_MIN_WIDTH,
      Math.min(AI_PANEL_MAX_WIDTH, Number(width) || AI_PANEL_DEFAULT_WIDTH)
    );
  }

  #maxDockedWidth(available = this.#availableContentWidth()) {
    return Math.max(
      AI_PANEL_MIN_WIDTH,
      Math.min(
        AI_PANEL_MAX_WIDTH,
        Math.floor(available - this.#paneGap() - AI_MIN_VIEWPORT_WIDTH)
      )
    );
  }

  #canDock(available = this.#availableContentWidth()) {
    return (
      available - this.#paneGap() - AI_PANEL_MIN_WIDTH >= AI_MIN_VIEWPORT_WIDTH
    );
  }

  #displayWidth(available = this.#availableContentWidth()) {
    const requested = this.#clampSavedWidth(this.#settings.panelWidth);
    if (this.#mode === "overlay") {
      return requested;
    }
    return Math.max(
      AI_PANEL_MIN_WIDTH,
      Math.min(requested, this.#maxDockedWidth(available))
    );
  }

  #setWidthVariable(width) {
    const value = `${Math.max(0, Math.round(width))}px`;
    this.#box?.style.setProperty("--devspace-ai-width", value);
    this.#box?.parentElement?.style.setProperty("--devspace-ai-width", value);
  }

  #panelWidth() {
    const host = this.#window.document.getElementById("devspace-ai-host");
    const rect = host?.getBoundingClientRect();
    if (rect && Number.isFinite(rect.width) && rect.width > 0) {
      return rect.width;
    }
    return this.#displayWidth();
  }

  #applyMode(mode) {
    const doc = this.#window.document;
    const wrapper = doc.getElementById("zen-tabbox-wrapper");
    const tabbox = doc.getElementById("tabbrowser-tabbox");
    const docked = mode === "docked";
    const overlay = mode === "overlay";
    wrapper?.classList.toggle("devspace-ai-open", mode !== "closed");
    wrapper?.classList.toggle("devspace-ai-docked", docked);
    wrapper?.classList.toggle("devspace-ai-overlay", overlay);
    this.#box?.classList.toggle("is-overlay", overlay);
    if (docked) {
      tabbox?.setAttribute("devspace-ai-open", "true");
    } else {
      tabbox?.removeAttribute("devspace-ai-open");
    }
    if (this.#splitter) {
      this.#splitter.collapsed = !(this.#open && docked);
    }
    this.#mode = mode;
    this.#voice?.layoutChanged();
  }

  #applyWidth() {
    if (!this.#box) {
      return;
    }
    const display = this.#displayWidth();
    this.#setWidthVariable(display);
    this.#splitter?.setAttribute("aria-valuenow", String(Math.round(display)));
  }

  #bindSplitter() {
    this.#splitterAbort?.abort();
    this.#splitterAbort = new this.#window.AbortController();
    const { signal } = this.#splitterAbort;
    this.#splitter.addEventListener(
      "pointerdown",
      event => {
        if (!this.#open || this.#mode !== "docked" || event.button !== 0) {
          return;
        }
        event.preventDefault();
        this.#resizeState = {
          pointerId: event.pointerId,
          startX: event.clientX,
          startWidth: this.#panelWidth(),
          lastX: event.clientX,
        };
        try {
          this.#splitter.setPointerCapture?.(event.pointerId);
        } catch {}
        this.#box.classList.add("is-resizing");
        this.#splitter.setAttribute("devspace-ai-resizing", "true");
      },
      { signal }
    );
    this.#window.addEventListener(
      "pointermove",
      event => {
        if (!this.#resizeState) {
          return;
        }
        this.#resizeState.lastX = event.clientX;
        if (this.#resizeFrame) {
          return;
        }
        this.#resizeFrame = this.#window.requestAnimationFrame(() => {
          this.#resizeFrame = 0;
          const state = this.#resizeState;
          if (!state || !this.#box) {
            return;
          }
          const width = this.#clampDragWidth(
            state.startWidth + state.startX - state.lastX
          );
          this.#setWidthVariable(width);
          this.#splitter?.setAttribute(
            "aria-valuenow",
            String(Math.round(width))
          );
        });
      },
      { signal }
    );
    const endResize = () => {
      if (!this.#resizeState) {
        return;
      }
      const { pointerId, startWidth, startX, lastX } = this.#resizeState;
      if (this.#resizeFrame) {
        this.#window.cancelAnimationFrame(this.#resizeFrame);
        this.#resizeFrame = 0;
      }
      const width = this.#clampDragWidth(startWidth + startX - lastX);
      this.#setWidthVariable(width);
      this.#resizeState = null;
      this.#box?.classList.remove("is-resizing");
      this.#splitter.removeAttribute("devspace-ai-resizing");
      try {
        this.#splitter.releasePointerCapture?.(pointerId);
      } catch {}
      this.#setWidth(width);
    };
    this.#window.addEventListener("pointerup", endResize, { signal });
    this.#window.addEventListener("pointercancel", endResize, { signal });
    this.#window.addEventListener(
      "blur",
      () => {
        if (this.#resizeState) {
          endResize();
        }
      },
      { signal }
    );
    this.#splitter.addEventListener(
      "keydown",
      event => {
        if (!this.#open || this.#mode !== "docked") {
          return;
        }
        const current = Math.round(this.#displayWidth());
        const maxWidth = this.#maxDockedWidth();
        let next = null;
        if (event.key === "ArrowLeft") {
          next = Math.min(maxWidth, current + 16);
        } else if (event.key === "ArrowRight") {
          next = Math.max(AI_PANEL_MIN_WIDTH, current - 16);
        } else if (event.key === "Home") {
          next = AI_PANEL_MIN_WIDTH;
        } else if (event.key === "End") {
          next = maxWidth;
        }
        if (next === null) {
          return;
        }
        event.preventDefault();
        this.#beginTransition();
        this.#setWidth(next);
      },
      { signal }
    );
  }

  #clampDragWidth(width) {
    const maxWidth = Math.min(AI_PANEL_MAX_WIDTH, this.#maxDockedWidth());
    return Math.max(
      AI_PANEL_MIN_WIDTH,
      Math.min(maxWidth, Math.round(Number(width) || AI_PANEL_DEFAULT_WIDTH))
    );
  }

  #scheduleComposerFocus() {
    if (this.#focusTimer) {
      this.#window.clearTimeout(this.#focusTimer);
    }
    this.#focusTimer = this.#window.setTimeout(() => {
      this.#focusTimer = 0;
      if (this.#open) {
        this.#panel?.focusComposer();
      }
    }, 180);
  }

  #clearTransitionListener() {
    if (this.#transitionTimer) {
      this.#window.clearTimeout(this.#transitionTimer);
      this.#transitionTimer = 0;
    }
    if (this.#transitionEndHandler) {
      this.#box?.removeEventListener(
        "transitionend",
        this.#transitionEndHandler
      );
      this.#transitionEndHandler = null;
    }
  }

  #beginTransition(callback = null) {
    if (!this.#box) {
      return;
    }
    this.#clearTransitionListener();
    const token = ++this.#transitionToken;
    const wrapper = this.#box.parentElement;
    this.#box.classList.add("is-transitioning");
    wrapper?.classList.add("is-transitioning");
    const finish = () => this.#finishTransition(token, callback);
    this.#transitionEndHandler = event => {
      if (event.target !== this.#box) {
        return;
      }
      if (
        !["width", "padding-inline-start", "opacity", "transform"].includes(
          event.propertyName
        )
      ) {
        return;
      }
      finish();
    };
    this.#box.addEventListener("transitionend", this.#transitionEndHandler);
    this.#transitionTimer = this.#window.setTimeout(
      finish,
      AI_TRANSITION_FALLBACK_MS
    );
  }

  #finishTransition(token, callback) {
    if (token !== this.#transitionToken) {
      return;
    }
    this.#clearTransitionListener();
    this.#box?.classList.remove("is-transitioning");
    this.#box?.parentElement?.classList.remove("is-transitioning");
    this.#voice?.layoutChanged();
    callback?.();
  }

  #setWidth(width) {
    const next = this.#clampSavedWidth(width);
    if (next === this.#settings.panelWidth) {
      this.#applyWidth();
      return;
    }
    this.#settings.panelWidth = next;
    this.#applyWidth();
    this.#saveSettings();
  }

  #syncSidebarMode() {
    if (!this.#box || !this.#splitter) {
      return;
    }
    const available = this.#availableContentWidth();
    if (!this.#open) {
      this.#applyMode(this.#mode);
      this.#applyWidth();
      return;
    }
    const target = this.#canDock(available) ? "docked" : "overlay";
    this.#applyMode(target);
    this.#applyWidth();
  }

  #returnFocus() {
    const target = this.#previousFocus;
    this.#previousFocus = null;
    if (
      target?.isConnected &&
      !target.hidden &&
      target.getClientRects().length &&
      target.ownerDocument === this.#window.document
    ) {
      target.focus();
      return;
    }
    this.#window.gBrowser?.selectedBrowser?.focus();
  }

  async addSitePolicy(value, decision = "allow", scope = "persistent") {
    const origin = normalizeOrigin(value);
    if (!origin) {
      return false;
    }
    const nextDecision = decision === "deny" ? "deny" : "allow";
    const nextScope = scope === "session" ? "session" : "persistent";
    this.#settings.sitePolicies = this.#settings.sitePolicies.filter(
      policy => policy.origin !== origin
    );
    this.#settings.sitePolicies.push({
      origin,
      decision: nextDecision,
      scope: nextScope,
    });
    this.#panel?.setSitePolicies(this.sitePolicies);
    await this.#saveSettings();
    await this.#syncPolicy();
    return true;
  }

  async removeSitePolicy(origin) {
    this.#settings.sitePolicies = this.#settings.sitePolicies.filter(
      policy => policy.origin !== origin
    );
    this.#panel?.setSitePolicies(this.sitePolicies);
    await this.#saveSettings();
    await this.#syncPolicy();
  }

  async #syncPolicy() {
    if (!this.#harness?.running) {
      return;
    }
    await this.#harness
      .request("/policy", {
        method: "POST",
        body: { sitePolicies: this.sitePolicies },
      })
      .catch(() => {});
  }

  async addAllowedDomain(value) {
    return this.addSitePolicy(value, "allow", "persistent");
  }

  async removeAllowedDomain(domain) {
    await this.removeSitePolicy(domain);
  }

  async refreshAudit() {
    if (!this.#harness?.running) {
      this.#panel?.setAudit([]);
      return;
    }
    try {
      const data = await this.#harness.request("/audit?limit=200");
      this.#panel?.setAudit(Array.isArray(data.entries) ? data.entries : []);
    } catch (error) {
      this.#panel?.addError(error.message || String(error));
    }
  }

  async exportAudit() {
    if (!this.#harness?.running) {
      return;
    }
    try {
      const data = await this.#harness.request("/audit?limit=500");
      const entries = Array.isArray(data.entries) ? data.entries : [];
      if (!entries.length) {
        return;
      }
      const text = entries.map(entry => JSON.stringify(entry)).join("\n");
      const blob = new Blob([`${text}\n`], {
        type: "application/x-ndjson",
      });
      const url = URL.createObjectURL(blob);
      const anchor = this.#window.document.createElementNS(
        "http://www.w3.org/1999/xhtml",
        "a"
      );
      const stamp = new Date().toISOString().replace(/[:.]/g, "-").slice(0, 19);
      anchor.href = url;
      anchor.download = `devspace-audit-${stamp}.ndjson`;
      anchor.style.display = "none";
      this.#window.document.documentElement.append(anchor);
      anchor.click();
      anchor.remove();
      this.#window.setTimeout(() => URL.revokeObjectURL(url), 30000);
    } catch (error) {
      this.#panel?.addError(error.message || String(error));
    }
  }

  async clearAudit() {
    if (!this.#harness?.running) {
      return;
    }
    try {
      await this.#harness.request("/audit", { method: "DELETE" });
      this.#panel?.setAudit([]);
    } catch (error) {
      this.#panel?.addError(error.message || String(error));
    }
  }

  async refreshHistory() {
    if (!this.#harness?.running) {
      this.#history = [];
      this.#panel?.setHistory([]);
      return;
    }
    try {
      const data = await this.#harness.request("/history?limit=30");
      this.#history = Array.isArray(data.tasks) ? data.tasks : [];
      this.#panel?.setHistory(this.#history);
    } catch (error) {
      this.#panel?.addError(error.message || String(error));
    }
  }

  async clearHistory() {
    if (!this.#harness?.running) {
      this.#history = [];
      this.#panel?.setHistory([]);
      return;
    }
    try {
      await this.#harness.request("/history", { method: "DELETE" });
      this.#history = [];
      this.#panel?.setHistory([]);
    } catch (error) {
      this.#panel?.addError(error.message || String(error));
    }
  }

  async refreshReceipts() {
    if (!this.#harness?.running) {
      this.#panel?.setReceipts([]);
      return;
    }
    try {
      const projectId = this.#context?.projectId || "";
      const data = await this.#harness.request(
        `/receipts?limit=30${
          projectId ? `&projectId=${encodeURIComponent(projectId)}` : ""
        }`
      );
      this.#panel?.setReceipts(data.receipts || []);
    } catch (error) {
      this.#panel?.addError(error.message || String(error));
    }
  }

  async refreshCheckpoints() {
    if (!this.#harness?.running) {
      this.#panel?.setCheckpoints([]);
      return;
    }
    try {
      const data = await this.#harness.request("/checkpoints");
      this.#panel?.setCheckpoints(data.checkpoints || []);
    } catch (error) {
      this.#panel?.addError(error.message || String(error));
    }
  }

  async refreshFlows() {
    if (!this.#harness?.running) {
      this.#panel?.setFlows([]);
      return;
    }
    try {
      const projectId = this.#context?.projectId || "";
      const data = await this.#harness.request(
        `/flows?${projectId ? `projectId=${encodeURIComponent(projectId)}` : ""}`
      );
      this.#panel?.setFlows(data.flows || []);
    } catch (error) {
      this.#panel?.addError(error.message || String(error));
    }
  }

  async openFlow(id) {
    if (!this.#harness?.running || !id) {
      return;
    }
    try {
      const data = await this.#harness.request(
        `/flows/${encodeURIComponent(id)}`
      );
      this.#panel?.setFlowDetail(data.flow || null);
      this.#panel?.setView("receipts");
      this.#panel?.setStatus("idle", "Review flow");
    } catch (error) {
      this.#panel?.addError(error.message || String(error));
    }
  }

  async runFlow(id) {
    if (!id || this.#busy) {
      return;
    }
    this.#busy = true;
    this.#panel?.setBusy(true);
    this.#panel?.setStatus("working", "Running flow");
    try {
      const data = await this.#harness.request(
        `/flows/${encodeURIComponent(id)}/run`,
        {
          method: "POST",
          body: {
            approvalMode: this.#settings.approvalMode,
            projectId: this.#context?.projectId ?? null,
            projectName: this.#context?.projectName || "",
            targetTabId: this.#context?.tabId ?? null,
            targetUrl: this.#context?.tabUrl || "",
            targetTitle: this.#context?.tabTitle || "",
          },
        }
      );
      this.refreshFlows();
      this.refreshReceipts();
      this.refreshHistory();
      if (data?.ok) {
        this.#panel?.setStatus("idle", "Flow verified");
      } else {
        this.#panel?.setStatus("idle", "Flow failed");
      }
    } catch (error) {
      this.#busy = false;
      this.#panel?.setBusy(false);
      this.#panel?.setStatus("idle", "Flow failed");
      this.#panel?.addError(error.message || String(error));
    }
  }

  async exportFlow(id) {
    if (!this.#harness?.running || !id) {
      return;
    }
    try {
      const data = await this.#harness.request(
        `/flows/${encodeURIComponent(id)}/export`
      );
      const blob = new Blob([JSON.stringify(data, null, 2)], {
        type: "application/json",
      });
      const url = URL.createObjectURL(blob);
      const anchor = this.#window.document.createElementNS(
        "http://www.w3.org/1999/xhtml",
        "a"
      );
      anchor.href = url;
      anchor.download = `${id}.flow.json`;
      anchor.click();
      this.#window.setTimeout(() => URL.revokeObjectURL(url), 30000);
    } catch (error) {
      this.#panel?.addError(error.message || String(error));
    }
  }

  async deleteFlow(id) {
    if (!this.#harness?.running || !id) {
      return;
    }
    try {
      await this.#harness.request(`/flows/${encodeURIComponent(id)}`, {
        method: "DELETE",
      });
      this.#panel?.setFlowDetail(null);
      this.refreshFlows();
    } catch (error) {
      this.#panel?.addError(error.message || String(error));
    }
  }

  async saveFlow(id, jsonText) {
    if (!this.#harness?.running || !id) {
      return;
    }
    try {
      const parsed = JSON.parse(jsonText);
      const data = await this.#harness.request(
        `/flows/${encodeURIComponent(id)}`,
        {
          method: "PATCH",
          body: {
            steps: parsed.steps,
            inputs: parsed.inputs,
          },
        }
      );
      this.#panel?.setFlowDetail(data.flow || null);
      this.refreshFlows();
      this.#panel?.setStatus("idle", "Flow saved");
    } catch (error) {
      this.#panel?.addError(error.message || String(error));
    }
  }

  async createFlowFromReceipt(taskId, batchId) {
    if (!taskId || !batchId || !this.#harness?.running) {
      return;
    }
    try {
      const data = await this.#harness.request("/flows/from-batch", {
        method: "POST",
        body: {
          taskId,
          batchId,
          projectId: this.#context?.projectId ?? null,
          projectName: this.#context?.projectName || "",
        },
      });
      this.#panel?.setFlowDetail(data.flow || null);
      this.#panel?.setView("receipts");
      this.refreshFlows();
      this.#panel?.setStatus("idle", "Flow saved");
    } catch (error) {
      this.#panel?.addError(error.message || String(error));
    }
  }

  async importFlow(text) {
    if (!this.#harness?.running) {
      return;
    }
    try {
      const spec = JSON.parse(String(text || ""));
      const data = await this.#harness.request("/flows/import", {
        method: "POST",
        body: {
          flow: {
            ...(spec.flow || spec),
            projectId:
              (spec.flow || spec).projectId ?? this.#context?.projectId ?? null,
            projectName:
              (spec.flow || spec).projectName ||
              this.#context?.projectName ||
              "",
          },
        },
      });
      this.#panel?.setFlowDetail(data.flow || null);
      this.#panel?.setView("receipts");
      this.refreshFlows();
      this.#panel?.setStatus("idle", "Flow imported");
    } catch (error) {
      this.#panel?.addError(error.message || String(error));
    }
  }

  async searchMemory(query) {
    if (!this.#harness?.running) {
      return;
    }
    const projectId = this.#context?.projectId;
    if (!projectId) {
      this.#panel?.addError("Open a project before searching memory.");
      return;
    }
    try {
      const data = await this.#harness.request(
        `/memory/search?projectId=${encodeURIComponent(
          projectId
        )}&q=${encodeURIComponent(query || "")}&limit=12`
      );
      this.#panel?.setMemoryResults(query, data.results || []);
      this.#panel?.setView("memory");
    } catch (error) {
      this.#panel?.addError(error.message || String(error));
    }
  }

  async exportMemory() {
    if (!this.#harness?.running) {
      return;
    }
    const projectId = this.#context?.projectId;
    if (!projectId) {
      this.#panel?.addError("Open a project before exporting memory.");
      return;
    }
    try {
      const data = await this.#harness.request(
        `/memory/export?projectId=${encodeURIComponent(projectId)}`
      );
      const blob = new Blob([JSON.stringify(data, null, 2)], {
        type: "application/json",
      });
      const url = URL.createObjectURL(blob);
      const anchor = this.#window.document.createElementNS(
        "http://www.w3.org/1999/xhtml",
        "a"
      );
      anchor.href = url;
      anchor.download = `devspace-memory-${projectId}.json`;
      anchor.click();
      this.#window.setTimeout(() => URL.revokeObjectURL(url), 30000);
    } catch (error) {
      this.#panel?.addError(error.message || String(error));
    }
  }

  async deleteMemory() {
    if (!this.#harness?.running) {
      return;
    }
    const projectId = this.#context?.projectId;
    if (!projectId) {
      this.#panel?.addError("Open a project before deleting memory.");
      return;
    }
    try {
      await this.#harness.request(
        `/memory?projectId=${encodeURIComponent(projectId)}`,
        { method: "DELETE" }
      );
      this.#panel?.setMemoryResults("", []);
      this.#panel?.setStatus("idle", "Project memory deleted");
    } catch (error) {
      this.#panel?.addError(error.message || String(error));
    }
  }

  async openReceipt(id) {
    if (!this.#harness?.running || !id) {
      return;
    }
    try {
      const data = await this.#harness.request(
        `/receipts/${encodeURIComponent(id)}`
      );
      this.#panel?.setReceiptDetail(data.receipt || null);
      this.#panel?.setView("receipts");
    } catch (error) {
      this.#panel?.addError(error.message || String(error));
    }
  }

  async resumeCheckpoint(taskId) {
    if (!this.#harness?.running) {
      return;
    }
    try {
      const data = await this.#harness.request("/checkpoints");
      const checkpoint = (data.checkpoints || []).find(
        entry => entry.taskId === taskId
      );
      if (!checkpoint) {
        this.#panel?.addError("That checkpoint is no longer available.");
        return;
      }
      const remaining = Array.isArray(checkpoint.remainingSteps)
        ? checkpoint.remainingSteps
            .map(step => step.op || "step")
            .filter(Boolean)
            .join(", ")
        : "";
      const draft = [
        "Resume this interrupted task from its checkpoint. Do not repeat any completed submission or side effect.",
        checkpoint.targetUrl
          ? `Return to ${checkpoint.targetUrl} first if needed.`
          : "",
        checkpoint.taskPrompt ? `Original task: ${checkpoint.taskPrompt}` : "",
        remaining
          ? `Remaining plan after the human handoff: ${remaining}. Use browser_act with an idempotencyKey for completion.`
          : "",
        "Verify the final state with assertions and report exactly what was verified.",
      ]
        .filter(Boolean)
        .join("\n");
      this.open();
      const input = this.#panel?.root?.querySelector("#devspace-ai-input");
      if (input) {
        input.value = draft;
        input.dispatchEvent(new this.#window.Event("input", { bubbles: true }));
        input.focus();
      }
      this.#panel?.setView("chat");
      this.#panel?.setStatus("idle", "Review checkpoint");
    } catch (error) {
      this.#panel?.addError(error.message || String(error));
    }
  }

  async resumeTask(id) {
    const entry = this.#history.find(item => item.id === id);
    if (!entry?.prompt || this.#busy) {
      return;
    }
    if (entry.engine) {
      this.#setEngine(entry.engine);
      this.#panel?.setModel(entry.model || "");
      this.#settings.models[entry.engine] = entry.model || "";
      this.#saveSettings();
    }
    this.#panel?.clearTask();
    this.#panel?.setBusy(false);
    this.#panel?.sendPrompt(entry.prompt);
  }

  #setModel(model) {
    this.#settings.models[this.#settings.engine] = String(model || "");
    this.#panel?.setSettings(this.settings);
    this.#saveSettings();
  }

  async saveLimits(values) {
    this.#settings.limits = normalizeLimits({
      ...this.#settings.limits,
      ...(values && typeof values === "object" ? values : {}),
    });
    this.#panel?.setSettings(this.settings);
    await this.#saveSettings();
    this.#panel?.setStatus("idle", "Limits saved");
    if (this.#harness?.running) {
      this.refreshHealth(true);
    }
    return { ...this.#settings.limits };
  }

  async resetLimits() {
    this.#settings.limits = { ...DEFAULT_LIMITS };
    this.#panel?.setSettings(this.settings);
    await this.#saveSettings();
    this.#panel?.setStatus("idle", "Default limits restored");
    if (this.#harness?.running) {
      this.refreshHealth(true);
    }
    return { ...this.#settings.limits };
  }

  async saveProviderPath(path, engine = this.#settings.engine) {
    const target = String(engine || this.#settings.engine || "");
    if (!target || !SAFE_PROVIDER_ID.test(target)) {
      return;
    }
    const value = String(path || "").trim();
    if (value && (value.length > 400 || hasUnsafeLineChars(value))) {
      this.#panel?.addError("That binary path is not valid.");
      return;
    }
    if (target === "local" && value && !/^https?:\/\//i.test(value)) {
      this.#panel?.addError(
        "The local provider expects an Ollama URL such as http://127.0.0.1:11434."
      );
      return;
    }
    if (value) {
      this.#settings.providers.paths[target] = value;
    } else {
      delete this.#settings.providers.paths[target];
    }
    this.#panel?.setSettings(this.settings);
    await this.#saveSettings();
    this.#panel?.setStatus(
      "idle",
      value ? "Binary saved" : "Using auto-detect"
    );
    await this.refreshHealth(true);
  }

  async setProviderDisabled(disabled, engine = this.#settings.engine) {
    const target = String(engine || this.#settings.engine || "");
    if (!target || !SAFE_PROVIDER_ID.test(target)) {
      return;
    }
    const next = new Set(this.#settings.providers.disabled);
    if (disabled) {
      next.add(target);
    } else {
      next.delete(target);
    }
    this.#settings.providers.disabled = [...next];
    this.#panel?.setSettings(this.settings);
    await this.#saveSettings();
    this.#panel?.setStatus(
      "idle",
      disabled ? "Provider disabled" : "Provider enabled"
    );
    await this.refreshHealth(true);
  }

  async saveReasoning(level, engine = this.#settings.engine) {
    const target = String(engine || this.#settings.engine || "");
    if (!target || !SAFE_PROVIDER_ID.test(target)) {
      return;
    }
    const value = String(level || "")
      .trim()
      .toLowerCase();
    if (value && !SAFE_REASONING.test(value)) {
      this.#panel?.addError("That reasoning level is not valid.");
      return;
    }
    if (value) {
      this.#settings.reasoning[target] = value;
    } else {
      delete this.#settings.reasoning[target];
    }
    this.#panel?.setSettings(this.settings);
    await this.#saveSettings();
    this.#panel?.setStatus("idle", "Model preference saved");
  }

  async saveModel(model, engine = this.#settings.engine) {
    const target = String(engine || this.#settings.engine || "");
    if (!target || !SAFE_PROVIDER_ID.test(target)) {
      return;
    }
    const value = String(model || "").trim();
    if (value && !SAFE_MODEL.test(value)) {
      this.#panel?.addError(
        "That model name contains unsupported characters. Use letters, numbers, dots, colons, slashes, or dashes."
      );
      return;
    }
    this.#settings.models[target] = value;
    if (target === this.#settings.engine) {
      this.#panel?.setModel(value);
    }
    this.#panel?.setSettings(this.settings);
    await this.#saveSettings();
    this.#panel?.setStatus("idle", "Model preference saved");
  }

  async addCustomEngine(entry) {
    const value = entry && typeof entry === "object" ? entry : {};
    let command = String(value.command || "").trim();
    let args = Array.isArray(value.args) ? value.args.map(String) : [];
    if (!args.length && command) {
      const parts = splitCommandLine(command);
      command = parts[0] || "";
      args = parts.slice(1);
    }
    const label = String(value.label || "").trim();
    if (!label || label.length > 60) {
      this.#panel?.addError(
        "Give the custom engine a name (60 characters or less)."
      );
      return;
    }
    if (!command || command.length > 400 || hasUnsafeLineChars(command)) {
      this.#panel?.addError(
        "Enter the agent command, for example `my-agent acp`."
      );
      return;
    }
    if (args.some(arg => arg.length > 200 || hasUnsafeLineChars(arg))) {
      this.#panel?.addError("Those command arguments are not valid.");
      return;
    }
    const base = label
      .toLowerCase()
      .replace(/[^a-z0-9._-]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 40);
    let id = base || `custom-${Date.now()}`;
    let suffix = 2;
    while (
      this.#settings.providers.custom.some(item => item.id === id) ||
      SAFE_PROVIDER_ID.test(`acp:${id}`) === false
    ) {
      id = `${base || "custom"}-${suffix++}`;
    }
    this.#settings.providers.custom.push({
      id,
      label,
      command,
      args,
    });
    this.#panel?.setSettings(this.settings);
    await this.#saveSettings();
    this.#panel?.setStatus("idle", "Custom engine added");
    const health = await this.refreshHealth(true);
    const provider = health?.providers?.find(item => item.id === `acp:${id}`);
    if (provider?.installed) {
      this.#setEngine(`acp:${id}`);
    } else {
      this.#panel?.setSettingsProvider(`acp:${id}`);
    }
    this.#panel?.setSettings(this.settings);
  }

  async removeCustomEngine(id) {
    const value = String(id || "").trim();
    const before = this.#settings.providers.custom.length;
    this.#settings.providers.custom = this.#settings.providers.custom.filter(
      item => item.id !== value
    );
    if (this.#settings.providers.custom.length === before) {
      return;
    }
    delete this.#settings.providers.paths[`acp:${value}`];
    this.#settings.providers.disabled =
      this.#settings.providers.disabled.filter(
        providerId => providerId !== `acp:${value}`
      );
    if (this.#settings.engine === `acp:${value}`) {
      this.#settings.engine = "claude-code";
      this.#panel?.setEngine("claude-code");
      this.#panel?.setSettingsProvider("claude-code");
    } else if (this.#panel?.settingsProvider === `acp:${value}`) {
      this.#panel?.setSettingsProvider("claude-code");
    }
    this.#panel?.setSettings(this.settings);
    await this.#saveSettings();
    this.#panel?.setStatus("idle", "Custom engine removed");
    await this.refreshHealth(true);
  }

  copyText(text) {
    const value = String(text || "");
    if (!value) {
      return;
    }
    try {
      Services.clipboard.setString(value, Ci.nsIClipboard.kGlobalClipboard);
      this.#panel?.setStatus("idle", "Copied");
    } catch (error) {
      this.#panel?.addError(error.message || String(error));
    }
  }

  openSetupDocs(url) {
    const value = String(url || "").trim();
    if (!/^https?:\/\//i.test(value)) {
      return;
    }
    try {
      if (typeof this.#window.openTrustedLinkIn === "function") {
        this.#window.openTrustedLinkIn(value, "tab", {
          relatedToCurrent: true,
        });
      } else {
        this.#window.open(value, "_blank");
      }
    } catch (error) {
      this.#panel?.addError(error.message || String(error));
    }
  }

  async #loadSettings() {
    const path = PathUtils.join(this.dataDir, SETTINGS_FILE);
    try {
      if (await IOUtils.exists(path)) {
        const raw = await IOUtils.readJSON(path);
        if (raw && typeof raw === "object") {
          const storedPolicies = [];
          const upsertPolicy = (value, decision, scope) => {
            const origin = normalizeOrigin(value);
            if (!origin) {
              return;
            }
            const entry = {
              origin,
              decision: decision === "deny" ? "deny" : "allow",
              scope: scope === "session" ? "session" : "persistent",
            };
            const index = storedPolicies.findIndex(
              policy => policy.origin === origin
            );
            if (index >= 0) {
              storedPolicies[index] = entry;
            } else {
              storedPolicies.push(entry);
            }
          };
          if (Array.isArray(raw.sitePolicies)) {
            for (const item of raw.sitePolicies) {
              if (!item || typeof item !== "object") {
                continue;
              }
              if (item.scope === "session") {
                continue;
              }
              upsertPolicy(item.origin, item.decision, "persistent");
            }
          }
          if (!storedPolicies.length && Array.isArray(raw.allowedDomains)) {
            for (const domain of raw.allowedDomains) {
              upsertPolicy(domain, "allow", "persistent");
            }
          }
          this.#settings = {
            version: SETTINGS_VERSION,
            engine: typeof raw.engine === "string" ? raw.engine : "claude-code",
            approvalMode: ["ask", "auto", "readonly"].includes(raw.approvalMode)
              ? raw.approvalMode
              : "ask",
            panelWidth: Math.max(
              320,
              Math.min(560, Number(raw.panelWidth) || 360)
            ),
            sitePolicies: storedPolicies,
            models:
              raw.models &&
              typeof raw.models === "object" &&
              !Array.isArray(raw.models)
                ? Object.fromEntries(
                    Object.entries(raw.models)
                      .filter(
                        ([key, value]) =>
                          SAFE_PROVIDER_ID.test(key) &&
                          typeof value === "string" &&
                          (!value || SAFE_MODEL.test(value))
                      )
                      .slice(0, 40)
                  )
                : {},
            reasoning: normalizeReasoning(raw.reasoning),
            limits: normalizeLimits(raw.limits),
            providers: normalizeProviderPreferences(raw.providers),
            voice: normalizeVoicePreferences(raw.voice),
          };
        }
      }
    } catch (error) {
      console.error("DEVSPACE AI: could not read settings", error);
    }
  }

  async #saveSettings() {
    const persistent = this.#settings.sitePolicies.filter(
      policy => policy.scope === "persistent"
    );
    const payload = {
      version: SETTINGS_VERSION,
      engine: this.#settings.engine,
      approvalMode: this.#settings.approvalMode,
      panelWidth: this.#settings.panelWidth,
      sitePolicies: persistent,
      allowedDomains: persistent
        .filter(policy => policy.decision === "allow")
        .map(policy => policy.origin),
      models: this.#settings.models,
      reasoning: this.#settings.reasoning,
      limits: this.#settings.limits,
      providers: this.#settings.providers,
      voice: cloneVoicePreferences(this.#settings.voice),
    };
    const serialized = JSON.stringify(payload, null, 2);
    this.#settingsSaveQueue = this.#settingsSaveQueue
      .then(async () => {
        await IOUtils.makeDirectory(this.dataDir, {
          createAncestors: true,
          ignoreExisting: true,
        });
        const path = PathUtils.join(this.dataDir, SETTINGS_FILE);
        await IOUtils.writeUTF8(path, serialized, {
          tmpPath: `${path}.tmp`,
        });
      })
      .catch(error => {
        console.error("DEVSPACE AI: could not save settings", error);
      });
    return this.#settingsSaveQueue;
  }

  async #openDataFolder() {
    try {
      await IOUtils.makeDirectory(this.dataDir, {
        createAncestors: true,
        ignoreExisting: true,
      });
      const file = await IOUtils.getFile(
        PathUtils.profileDir,
        "devspace",
        "ai"
      );
      file.reveal();
    } catch (error) {
      console.error("DEVSPACE AI: could not open the data folder", error);
    }
  }
}
