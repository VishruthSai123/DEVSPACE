/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

import { DevSpaceAIBridge } from "resource:///modules/zen/devspace/ai/DevSpaceAIBridge.sys.mjs";
import { DevSpaceAIHarness } from "resource:///modules/zen/devspace/ai/DevSpaceAIHarness.sys.mjs";
import { DevSpaceAIPanel } from "resource:///modules/zen/devspace/ai/DevSpaceAIPanel.sys.mjs";

const SETTINGS_FILE = "settings.json";

export class DevSpaceAIController {
  #window;
  #host;
  #panel = null;
  #harness = null;
  #bridge = null;
  #settings = {
    engine: "claude-code",
    approvalMode: "ask",
    panelWidth: 380,
    allowedDomains: [],
    models: {},
  };
  #context = null;
  #busy = false;
  #activeTaskId = null;
  #destroyed = false;
  #history = [];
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
      this.#panel?.addApproval(event);
      this.#panel?.open();
      this.#panel?.setStatus("waiting", "Waiting for approval");
    },
    approval_resolved: event => {
      this.#panel?.resolveApproval(event.id);
      if (event.decision === "allow_domain" && event.domain) {
        this.addAllowedDomain(event.domain).catch(() => {});
      }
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
    },
    done: event => {
      this.#busy = false;
      this.#panel?.finishAssistantStream();
      this.#panel?.setBusy(false);
      this.#panel?.setStatus("idle", "Ready");
      this.#panel?.addDone(event);
      this.refreshHealth();
    },
    task_finished: () => {
      this.#activeTaskId = null;
      this.#busy = false;
      this.#bridge?.setTaskTab(null);
      this.#panel?.finishAssistantStream();
      this.#panel?.setBusy(false);
      this.#panel?.setStatus("idle", "Ready");
      this.refreshHealth();
      this.refreshHistory();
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

  async init() {
    const browser = this.#window.document.getElementById("browser");
    if (!browser) {
      throw new Error("DEVSPACE AI could not find the browser surface.");
    }
    await this.#loadSettings();
    this.#bridge = new DevSpaceAIBridge(this.#window, this.#host);
    this.#panel = new DevSpaceAIPanel(this.#window.document, {
      onOpen: () =>
        this.#ensureHarness().catch(error => {
          this.#panel?.addError(
            error.message || String(error),
            "The local harness is separate from your provider account. It only runs on this computer."
          );
          this.#panel?.setStatus("idle", "Harness stopped");
        }),
      onClose: () => this.#handlePanelClosed(),
      onSend: prompt => this.startTask(prompt),
      onStop: () => this.stopTask(),
      onNewTask: () => this.#newTask(),
      onApproval: (id, decision) => this.approve(id, decision),
      onRefreshContext: () => this.refreshContext(),
      onRefreshEngines: () => this.refreshHealth(),
      onEngineChange: engine => this.#setEngine(engine),
      onModeChange: mode => this.#setMode(mode),
      onResize: width => this.#setWidth(width),
      onOpenDataFolder: () => this.#openDataFolder(),
      onAddDomain: domain => this.addAllowedDomain(domain),
      onRemoveDomain: domain => this.removeAllowedDomain(domain),
      onRefreshAudit: () => this.refreshAudit(),
      onExportAudit: () => this.exportAudit(),
      onClearAudit: () => this.clearAudit(),
      onModelChange: model => this.#setModel(model),
      onRefreshHistory: () => this.refreshHistory(),
      onResumeTask: id => this.resumeTask(id),
    });
    this.#panel.mount(browser);
    this.#panel.setWidth(this.#settings.panelWidth);
    this.#panel.setMode(this.#settings.approvalMode);
    this.#panel.setEngine(this.#settings.engine);
    this.#panel.setModel(this.#settings.models[this.#settings.engine] || "");
    this.#panel.setAllowedDomains(this.#settings.allowedDomains);
    this.#panel.setHarness("stopped");
    this.#panel.setContext(this.#host.getAIContext?.() ?? null);
  }

  destroy() {
    this.#destroyed = true;
    this.#harness?.stop().catch(() => {});
    this.#harness = null;
    this.#panel?.root?.remove();
    this.#panel = null;
    this.#bridge = null;
  }

  open() {
    this.#panel?.open();
    this.refreshContext();
  }

  close() {
    this.#panel?.close();
  }

  #handlePanelClosed() {
    if (this.#busy) {
      this.stopTask();
    }
  }

  toggle() {
    if (this.#panel?.isOpen) {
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

  setBounds(bounds) {
    this.#panel?.setBounds(bounds);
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
      return this.#harness;
    } catch (error) {
      this.#panel?.setHarness("stopped");
      throw error;
    }
  }

  async refreshHealth() {
    if (!this.#harness?.running) {
      this.#panel?.setHealth(null);
      return null;
    }
    try {
      const health = await this.#harness.request("/health");
      this.#panel?.setHealth(health);
      const engine = this.#panel?.engine;
      if (engine) {
        this.#settings.engine = engine;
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

  async startTask(prompt) {
    if (this.#busy) {
      return;
    }
    this.refreshContext();
    const context = this.#context;
    if (!context?.tabId) {
      this.#panel?.addError(
        "Open a normal web page before starting an AI task.",
        "The agent operates on the current tab only."
      );
      return;
    }
    this.#busy = true;
    this.#panel?.setBusy(true);
    this.#panel?.setStatus("working", "Working");
    try {
      const harness = await this.#ensureHarness();
      this.#bridge.setTaskTab(context.tabId);
      await harness.request("/task", {
        method: "POST",
        body: {
          prompt,
          engine: this.#panel?.engine || this.#settings.engine,
          approvalMode: this.#settings.approvalMode,
          targetTabId: context.tabId,
          targetUrl: context.tabUrl,
          targetTitle: context.tabTitle,
          projectName: context.projectName,
          projectId: context.projectId,
          allowedDomains: this.#settings.allowedDomains,
          model: this.#panel?.model || "",
        },
      });
    } catch (error) {
      this.#busy = false;
      this.#panel?.setBusy(false);
      this.#panel?.setStatus("idle", "Ready");
      this.#panel?.addError(error.message || String(error));
    }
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
    this.#bridge?.setTaskTab(null);
    this.#panel?.setBusy(false);
    this.#panel?.setStatus("idle", "Stopped");
    this.#panel?.setHarness("running");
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
    this.#bridge?.setTaskTab(null);
    this.#busy = false;
    this.#panel?.setBusy(false);
    this.#panel?.setStatus("idle", "Ready");
  }

  async #onHarnessExit(stderr) {
    this.#busy = false;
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

  #setWidth(width) {
    this.#settings.panelWidth = Math.max(
      320,
      Math.min(560, Number(width) || 380)
    );
    this.#panel?.setWidth(this.#settings.panelWidth);
    this.#saveSettings();
  }

  async addAllowedDomain(value) {
    let origin = "";
    try {
      const url = new URL(String(value || "").trim());
      if (url.protocol === "http:" || url.protocol === "https:") {
        origin = url.origin;
      }
    } catch {
      return false;
    }
    if (!origin) {
      return false;
    }
    if (!this.#settings.allowedDomains.includes(origin)) {
      this.#settings.allowedDomains.push(origin);
    }
    this.#panel?.setAllowedDomains(this.#settings.allowedDomains);
    await this.#saveSettings();
    if (this.#harness?.running) {
      await this.#harness
        .request("/policy", {
          method: "POST",
          body: { allowedDomains: this.#settings.allowedDomains },
        })
        .catch(() => {});
    }
    return true;
  }

  async removeAllowedDomain(domain) {
    this.#settings.allowedDomains = this.#settings.allowedDomains.filter(
      item => item !== domain
    );
    this.#panel?.setAllowedDomains(this.#settings.allowedDomains);
    await this.#saveSettings();
    if (this.#harness?.running) {
      await this.#harness
        .request("/policy", {
          method: "POST",
          body: { allowedDomains: this.#settings.allowedDomains },
        })
        .catch(() => {});
    }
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
    this.#saveSettings();
  }

  async #loadSettings() {
    const path = PathUtils.join(this.dataDir, SETTINGS_FILE);
    try {
      if (await IOUtils.exists(path)) {
        const raw = await IOUtils.readJSON(path);
        if (raw && typeof raw === "object") {
          this.#settings = {
            engine: typeof raw.engine === "string" ? raw.engine : "claude-code",
            approvalMode: ["ask", "auto", "readonly"].includes(raw.approvalMode)
              ? raw.approvalMode
              : "ask",
            panelWidth: Math.max(
              320,
              Math.min(560, Number(raw.panelWidth) || 380)
            ),
            allowedDomains: Array.isArray(raw.allowedDomains)
              ? raw.allowedDomains.filter(
                  domain => typeof domain === "string" && domain.trim()
                )
              : [],
            models:
              raw.models &&
              typeof raw.models === "object" &&
              !Array.isArray(raw.models)
                ? Object.fromEntries(
                    Object.entries(raw.models).filter(
                      ([key, value]) =>
                        typeof key === "string" && typeof value === "string"
                    )
                  )
                : {},
          };
        }
      }
    } catch (error) {
      console.error("DEVSPACE AI: could not read settings", error);
    }
  }

  async #saveSettings() {
    try {
      await IOUtils.makeDirectory(this.dataDir, {
        createAncestors: true,
        ignoreExisting: true,
      });
      const path = PathUtils.join(this.dataDir, SETTINGS_FILE);
      await IOUtils.writeUTF8(path, JSON.stringify(this.#settings, null, 2), {
        tmpPath: `${path}.tmp`,
      });
    } catch (error) {
      console.error("DEVSPACE AI: could not save settings", error);
    }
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
