/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

const ICONS = {
  sparkles: "chrome://browser/skin/zen-icons/sparkles.svg",
  close: "chrome://browser/skin/zen-icons/close.svg",
  plus: "chrome://browser/skin/zen-icons/plus.svg",
  send: "chrome://browser/skin/zen-icons/arrow-up.svg",
  stop: "chrome://browser/skin/zen-icons/media-pause.svg",
  reload: "chrome://browser/skin/zen-icons/reload.svg",
  settings: "chrome://browser/skin/zen-icons/settings.svg",
  folder: "chrome://browser/skin/zen-icons/folder.svg",
  link: "chrome://browser/skin/zen-icons/link.svg",
};

const MODEL_SUGGESTIONS = {
  "claude-code": ["default", "sonnet", "opus", "haiku"],
  codex: ["default", "gpt-5.2-codex", "gpt-5.1-codex", "gpt-5-codex", "gpt-5"],
};

const PANEL_MARKUP = `
  <aside class="devspace-ai-panel" role="complementary" aria-label="DEVSPACE AI">
    <div class="devspace-ai-resize" data-ai-resize="true" role="separator" aria-orientation="vertical" aria-label="Resize AI panel"></div>
    <header class="devspace-ai-header">
      <div class="devspace-ai-identity">
        <span class="devspace-ai-mark" aria-hidden="true">
          <img class="devspace-ai-mark-icon" src="${ICONS.sparkles}" alt="" />
        </span>
        <span class="devspace-ai-identity-text">
          <strong>DEVSPACE AI</strong>
          <small id="devspace-ai-engine-label">Claude Code</small>
        </span>
      </div>
      <div class="devspace-ai-header-actions">
        <button class="devspace-ai-icon-button" data-ai-action="new-task" title="New task" aria-label="New task">
          <img class="devspace-ai-icon" src="${ICONS.plus}" alt="" />
        </button>
        <button class="devspace-ai-icon-button" data-ai-action="close" title="Close AI panel" aria-label="Close AI panel">
          <img class="devspace-ai-icon" src="${ICONS.close}" alt="" />
        </button>
      </div>
    </header>
    <div class="devspace-ai-statusbar">
      <span class="devspace-ai-dot" id="devspace-ai-dot"></span>
      <span id="devspace-ai-status">Ready</span>
      <span class="devspace-ai-status-spacer"></span>
      <input id="devspace-ai-model" class="devspace-ai-model" list="devspace-ai-model-options" placeholder="Auto model" aria-label="Model" />
      <datalist id="devspace-ai-model-options"></datalist>
      <select id="devspace-ai-engine-select" class="devspace-ai-engine-select" aria-label="AI engine"></select>
    </div>
    <div class="devspace-ai-context">
      <span class="devspace-ai-context-icon" aria-hidden="true">
        <img class="devspace-ai-icon" src="${ICONS.link}" alt="" />
      </span>
      <span class="devspace-ai-context-text">
        <strong id="devspace-ai-project">No project</strong>
        <small id="devspace-ai-tab">No active tab</small>
      </span>
      <button class="devspace-ai-icon-button" data-ai-action="refresh-context" title="Refresh context" aria-label="Refresh context">
        <img class="devspace-ai-icon" src="${ICONS.reload}" alt="" />
      </button>
    </div>
    <nav class="devspace-ai-tabs" role="tablist" aria-label="AI panel views">
      <button class="devspace-ai-tab is-active" data-ai-tab="chat" role="tab" aria-selected="true">Chat</button>
      <button class="devspace-ai-tab" data-ai-tab="activity" role="tab" aria-selected="false">
        Activity <span class="devspace-ai-count" id="devspace-ai-activity-count">0</span>
      </button>
      <button class="devspace-ai-tab" data-ai-tab="context" role="tab" aria-selected="false">Context</button>
      <button class="devspace-ai-tab" data-ai-tab="history" role="tab" aria-selected="false">History</button>
      <button class="devspace-ai-tab" data-ai-tab="audit" role="tab" aria-selected="false">Audit</button>
    </nav>
    <div class="devspace-ai-body">
      <section class="devspace-ai-view" data-ai-view="chat">
        <div class="devspace-ai-transcript" id="devspace-ai-transcript" aria-live="polite"></div>
        <div class="devspace-ai-empty" id="devspace-ai-empty">
          <span class="devspace-ai-empty-mark" aria-hidden="true">
            <img class="devspace-ai-empty-icon" src="${ICONS.sparkles}" alt="" />
          </span>
          <strong>Work with the page, not around it.</strong>
          <p>DEVSPACE can read this tab, use your saved project resources, and act in the browser with your approval.</p>
          <div class="devspace-ai-suggestions">
            <button data-ai-suggestion="Summarize this page">Summarize this page</button>
            <button data-ai-suggestion="List the links and controls on this page">List links and controls</button>
            <button data-ai-suggestion="What can I do in this project?">What can I do here?</button>
            <button data-ai-suggestion="Open a saved resource from this project">Open a saved resource</button>
          </div>
          <div class="devspace-ai-setup" id="devspace-ai-setup" hidden>
            <strong>Set up an engine</strong>
            <p id="devspace-ai-setup-text"></p>
            <button class="devspace-ai-button" data-ai-action="refresh-engines">Check again</button>
          </div>
        </div>
        <div class="devspace-ai-approval" id="devspace-ai-approval" hidden>
          <div class="devspace-ai-approval-head">
            <span class="devspace-ai-approval-dot" aria-hidden="true"></span>
            <strong>Approval needed</strong>
          </div>
          <p id="devspace-ai-approval-reason"></p>
          <code id="devspace-ai-approval-target"></code>
          <div class="devspace-ai-approval-actions">
            <button class="devspace-ai-button devspace-ai-button-primary" data-ai-approval="allow">Allow once</button>
            <button class="devspace-ai-button" data-ai-approval="allow_task">Always this task</button>
            <button class="devspace-ai-button" data-ai-approval="allow_domain">Always this site</button>
            <button class="devspace-ai-button" data-ai-approval="deny">Deny</button>
          </div>
        </div>
        <div class="devspace-ai-composer">
          <textarea id="devspace-ai-input" rows="1" placeholder="Ask about this page or tell the agent what to do…"></textarea>
          <div class="devspace-ai-composer-row">
            <select id="devspace-ai-mode" class="devspace-ai-mode" aria-label="Action approval mode">
              <option value="ask">Ask before actions</option>
              <option value="auto">Auto-allow actions</option>
              <option value="readonly">Read-only</option>
            </select>
            <span class="devspace-ai-scope" id="devspace-ai-scope">Current tab</span>
            <button class="devspace-ai-send" data-ai-action="send" title="Send" aria-label="Send">
              <img class="devspace-ai-icon" src="${ICONS.send}" alt="" />
            </button>
            <button class="devspace-ai-stop" data-ai-action="stop" title="Stop" aria-label="Stop" hidden>
              <img class="devspace-ai-icon" src="${ICONS.stop}" alt="" />
            </button>
          </div>
        </div>
      </section>
      <section class="devspace-ai-view" data-ai-view="activity" hidden>
        <div class="devspace-ai-plan-heading">Plan</div>
        <div class="devspace-ai-plan" id="devspace-ai-plan"></div>
        <div class="devspace-ai-plan-empty" id="devspace-ai-plan-empty">No plan shared by this engine.</div>
        <div class="devspace-ai-activity-heading">Actions</div>
        <div class="devspace-ai-activity" id="devspace-ai-activity"></div>
        <div class="devspace-ai-activity-empty" id="devspace-ai-activity-empty">No actions yet.</div>
      </section>
      <section class="devspace-ai-view" data-ai-view="context" hidden>
        <div class="devspace-ai-domain-editor">
          <div class="devspace-ai-domain-heading">Allowed sites</div>
          <div class="devspace-ai-domain-add">
            <input id="devspace-ai-domain-input" type="text" placeholder="https://example.com" aria-label="Allowed site" />
            <button class="devspace-ai-button" data-ai-action="add-domain">Add</button>
          </div>
          <div class="devspace-ai-domain-list" id="devspace-ai-domain-list"></div>
        </div>
        <div class="devspace-ai-context-list" id="devspace-ai-context-list"></div>
      </section>
      <section class="devspace-ai-view" data-ai-view="history" hidden>
        <div class="devspace-ai-history" id="devspace-ai-history"></div>
        <div class="devspace-ai-history-empty" id="devspace-ai-history-empty">No tasks yet.</div>
      </section>
      <section class="devspace-ai-view" data-ai-view="audit" hidden>
        <div class="devspace-ai-audit-toolbar">
          <span id="devspace-ai-audit-count">0 actions</span>
          <span class="devspace-ai-audit-toolbar-actions">
            <button class="devspace-ai-button devspace-ai-button-small" data-ai-action="export-audit">Export</button>
            <button class="devspace-ai-button devspace-ai-button-small" data-ai-action="clear-audit">Clear</button>
          </span>
        </div>
        <div class="devspace-ai-audit" id="devspace-ai-audit"></div>
        <div class="devspace-ai-audit-empty" id="devspace-ai-audit-empty">No audit records yet.</div>
      </section>
    </div>
    <footer class="devspace-ai-footer">
      <button class="devspace-ai-footer-button" data-ai-action="open-settings">
        <img class="devspace-ai-icon" src="${ICONS.settings}" alt="" />
        Engine details
      </button>
      <span id="devspace-ai-harness-status">Local harness stopped</span>
    </footer>
  </aside>
`;

function createElement(document, tag, options = {}) {
  const element = document.createElement(tag);
  if (options.className) {
    element.className = options.className;
  }
  if (options.text !== undefined) {
    element.textContent = options.text;
  }
  if (options.attributes) {
    for (const [name, value] of Object.entries(options.attributes)) {
      if (value !== null && value !== undefined && value !== false) {
        element.setAttribute(name, String(value));
      }
    }
  }
  if (options.dataset) {
    for (const [name, value] of Object.entries(options.dataset)) {
      element.dataset[name] = String(value);
    }
  }
  if (options.children) {
    for (const child of options.children) {
      if (child) {
        element.append(child);
      }
    }
  }
  return element;
}

function normalizeToolName(name) {
  return String(name ?? "")
    .replace(/^MCP Tool\s+/i, "")
    .replace(/^mcp__[^_]+__/, "")
    .trim();
}

function toolLabel(name) {
  const base = normalizeToolName(name);
  const labels = {
    browser_snapshot: "Read page",
    browser_page_info: "Page info",
    browser_screenshot: "Screenshot",
    browser_tabs: "Tabs",
    browser_click: "Click",
    browser_type: "Type",
    browser_select: "Select",
    browser_scroll: "Scroll",
    browser_hover: "Hover",
    browser_drag: "Drag",
    browser_key: "Key",
    browser_upload: "Upload",
    browser_download: "Download",
    browser_downloads: "Downloads",
    browser_navigate: "Navigate",
    browser_back: "Back",
    browser_forward: "Forward",
    browser_reload: "Reload",
    browser_tab_open: "Open tab",
    browser_tab_switch: "Switch tab",
    browser_tab_close: "Close tab",
    devspace_projects: "Projects",
    devspace_resources: "Resources",
    devspace_open_resource: "Open resource",
    devspace_save_snapshot: "Save snapshot",
    shell: "Shell command",
  };
  return labels[base] || base;
}

function providerStatus(provider) {
  if (!provider.installed) {
    return "Not installed";
  }
  if (provider.browserTools === false) {
    return "Not enabled";
  }
  if (!provider.signedIn) {
    return "Sign in";
  }
  if (provider.error) {
    return "Not ready";
  }
  return "Ready";
}

function toolSummary(name, input) {
  if (!input) {
    return "";
  }
  const base = normalizeToolName(name);
  if (base === "browser_navigate" || base === "browser_tab_open") {
    return input.url || "";
  }
  if (
    base === "browser_click" ||
    base === "browser_type" ||
    base === "browser_select"
  ) {
    return input.ref ? `ref ${input.ref}` : "";
  }
  if (base === "browser_tab_switch" || base === "browser_tab_close") {
    return input.tabId ? `tab ${input.tabId}` : "";
  }
  if (base === "devspace_open_resource") {
    return input.resourceId || "";
  }
  if (base === "shell") {
    return input.command || "";
  }
  return "";
}

export class DevSpaceAIPanel {
  #document;
  #root;
  #panel;
  #callbacks;
  #state = {
    status: "idle",
    statusText: "Ready",
    health: null,
    harness: "stopped",
    context: null,
    messages: [],
    tools: [],
    approvals: [],
    taskId: null,
    busy: false,
    engine: "claude-code",
    mode: "ask",
    error: null,
    allowedDomains: [],
    audit: [],
    plan: [],
    history: [],
    model: "",
  };
  #autoScroll = true;
  #resizeState = null;
  #engineChosen = false;

  constructor(document, callbacks = {}) {
    this.#document = document;
    this.#callbacks = callbacks;
  }

  mount(container) {
    const parsed = new DOMParser().parseFromString(
      `<body>${PANEL_MARKUP}</body>`,
      "text/html"
    );
    this.#root = createElement(this.#document, "div", {
      className: "devspace-ai-root",
      attributes: { id: "devspace-ai-root", hidden: true },
    });
    for (const child of [...parsed.body.childNodes]) {
      this.#root.append(this.#document.importNode(child, true));
    }
    container.append(this.#root);
    this.#panel = this.#root.querySelector(".devspace-ai-panel");
    this.#bind();
    this.#render();
  }

  get root() {
    return this.#root;
  }

  get isOpen() {
    return !!this.#root && !this.#root.hidden;
  }

  open() {
    if (!this.#root) {
      return;
    }
    this.#root.hidden = false;
    this.#callbacks.onOpen?.();
    this.focusComposer();
  }

  close() {
    if (!this.#root) {
      return;
    }
    this.#root.hidden = true;
    this.#callbacks.onClose?.();
  }

  toggle() {
    if (this.isOpen) {
      this.close();
    } else {
      this.open();
    }
  }

  focusComposer() {
    this.#root?.querySelector("#devspace-ai-input")?.focus();
  }

  setWidth(width) {
    const value = Math.max(320, Math.min(560, Number(width) || 380));
    this.#panel?.style.setProperty("--devspace-ai-width", `${value}px`);
  }

  setBounds(bounds = {}) {
    for (const key of ["top", "right", "bottom", "left"]) {
      if (bounds[key] === undefined) {
        continue;
      }
      this.#panel?.style.setProperty(
        `--devspace-ai-${key}`,
        `${Math.max(0, Number(bounds[key]) || 0)}px`
      );
    }
  }

  setContext(context) {
    this.#state.context = context;
    this.#renderContext();
    this.#renderScope();
  }

  setHealth(health) {
    this.#state.health = health;
    this.#renderEngines();
    this.#renderSetup();
    this.#renderStatus();
    this.#renderContextList();
  }

  setAllowedDomains(domains) {
    this.#state.allowedDomains = Array.isArray(domains) ? domains : [];
    this.#renderAllowedDomains();
  }

  get model() {
    return this.#root?.querySelector("#devspace-ai-model")?.value.trim() || "";
  }

  setModel(value) {
    this.#state.model = String(value || "");
    const input = this.#root?.querySelector("#devspace-ai-model");
    if (input && input.value !== this.#state.model) {
      input.value = this.#state.model;
    }
  }

  setHistory(entries) {
    this.#state.history = Array.isArray(entries) ? entries : [];
    this.#renderHistory();
  }

  sendPrompt(prompt) {
    this.#sendPrompt(prompt);
  }

  setAudit(entries) {
    this.#state.audit = Array.isArray(entries) ? entries : [];
    this.#renderAudit();
  }

  setPlan(entries) {
    this.#state.plan = Array.isArray(entries) ? entries : [];
    this.#renderPlan();
  }

  setHarness(status) {
    this.#state.harness = status;
    const footer = this.#root?.querySelector("#devspace-ai-harness-status");
    if (footer) {
      if (status === "running") {
        footer.textContent = "Local harness running";
      } else if (status === "starting") {
        footer.textContent = "Starting local harness…";
      } else {
        footer.textContent = "Local harness stopped";
      }
    }
  }

  setEngine(engine) {
    this.#state.engine = engine;
    this.#renderEngines();
  }

  setMode(mode) {
    this.#state.mode = mode;
    const select = this.#root?.querySelector("#devspace-ai-mode");
    if (select) {
      select.value = mode;
    }
  }

  setStatus(status, text) {
    this.#state.status = status;
    this.#state.statusText = text || status;
    this.#state.busy = status === "working" || status === "waiting";
    this.#renderStatus();
    this.#renderComposer();
  }

  addMessage(message) {
    this.#state.messages.push(message);
    this.#renderTranscript();
    this.#renderEmpty();
  }

  appendAssistantDelta(text) {
    const last = this.#state.messages.at(-1);
    if (last?.role === "assistant" && last.streaming) {
      last.text += text;
    } else {
      this.#state.messages.push({
        role: "assistant",
        text,
        streaming: true,
      });
    }
    this.#renderTranscript();
    this.#renderEmpty();
  }

  finishAssistantStream() {
    const last = this.#state.messages.at(-1);
    if (last?.role === "assistant") {
      last.streaming = false;
      this.#renderTranscript();
    }
  }

  addError(message, hint = null) {
    this.#state.messages.push({ role: "error", text: message, hint });
    this.#state.error = message;
    this.#renderTranscript();
    this.#renderEmpty();
  }

  addDone(result) {
    this.#state.messages.push({
      role: "done",
      text: "Task complete",
      result,
    });
    this.#renderTranscript();
  }

  get engine() {
    return this.#state.engine;
  }

  addTool(tool) {
    const record = {
      ...tool,
      status: tool.status || "running",
      startedAt: Date.now(),
    };
    this.#state.tools.push(record);
    this.#state.messages.push({ role: "tool", tool: record });
    this.#renderActivity();
    this.#renderTranscript();
    this.#renderEmpty();
    this.#renderActivityCount();
  }

  updateTool(id, patch) {
    const tool = this.#state.tools.find(item => item.id === id);
    if (!tool) {
      return;
    }
    Object.assign(tool, patch, { finishedAt: Date.now() });
    this.#renderActivity();
    this.#renderTranscript();
    this.#renderActivityCount();
  }

  addApproval(approval) {
    this.#state.approvals.push(approval);
    this.#renderApproval();
    this.#renderActivityCount();
  }

  resolveApproval(id) {
    this.#state.approvals = this.#state.approvals.filter(
      item => item.id !== id
    );
    this.#renderApproval();
    this.#renderActivityCount();
  }

  clearTask() {
    this.#state.messages = [];
    this.#state.tools = [];
    this.#state.approvals = [];
    this.#state.plan = [];
    this.#state.taskId = null;
    this.#state.error = null;
    this.#state.busy = false;
    this.#state.status = "idle";
    this.#state.statusText = "Ready";
    this.#renderTranscript();
    this.#renderPlan();
    this.#renderActivity();
    this.#renderApproval();
    this.#renderEmpty();
    this.#renderStatus();
    this.#renderComposer();
    this.#renderActivityCount();
  }

  setBusy(busy) {
    this.#state.busy = busy;
    this.#renderComposer();
    this.#renderStatus();
  }

  setView(view) {
    for (const button of this.#root.querySelectorAll("[data-ai-tab]")) {
      const active = button.dataset.aiTab === view;
      button.classList.toggle("is-active", active);
      button.setAttribute("aria-selected", String(active));
    }
    for (const section of this.#root.querySelectorAll("[data-ai-view]")) {
      section.hidden = section.dataset.aiView !== view;
    }
    if (view === "activity") {
      this.#renderPlan();
      this.#renderActivity();
    } else if (view === "context") {
      this.#renderContextList();
      this.#renderAllowedDomains();
    } else if (view === "history") {
      this.#callbacks.onRefreshHistory?.();
      this.#renderHistory();
    } else if (view === "audit") {
      this.#callbacks.onRefreshAudit?.();
      this.#renderAudit();
    }
  }

  #bind() {
    this.#root.addEventListener("click", event => {
      const tab = event.target.closest("[data-ai-tab]");
      if (tab) {
        this.setView(tab.dataset.aiTab);
        return;
      }
      const action = event.target.closest("[data-ai-action]");
      if (action) {
        this.#handleAction(action.dataset.aiAction);
        return;
      }
      const suggestion = event.target.closest("[data-ai-suggestion]");
      if (suggestion) {
        this.#sendPrompt(suggestion.dataset.aiSuggestion);
        return;
      }
      const removeDomain = event.target.closest("[data-ai-domain-remove]");
      if (removeDomain) {
        this.#callbacks.onRemoveDomain?.(removeDomain.dataset.aiDomainRemove);
        return;
      }
      const resume = event.target.closest("[data-ai-resume]");
      if (resume) {
        this.#callbacks.onResumeTask?.(resume.dataset.aiResume);
        return;
      }
      const approval = event.target.closest("[data-ai-approval]");
      if (approval) {
        const current = this.#state.approvals[0];
        if (current) {
          this.#callbacks.onApproval?.(current.id, approval.dataset.aiApproval);
        }
      }
    });
    this.#root
      .querySelector("#devspace-ai-input")
      ?.addEventListener("keydown", event => {
        if (event.key === "Enter" && !event.shiftKey) {
          event.preventDefault();
          this.#sendFromComposer();
        }
      });
    this.#root
      .querySelector("#devspace-ai-input")
      ?.addEventListener("input", event => {
        const input = event.currentTarget;
        input.style.height = "auto";
        input.style.height = `${Math.min(input.scrollHeight, 140)}px`;
      });
    this.#root
      .querySelector("#devspace-ai-engine-select")
      ?.addEventListener("change", event => {
        this.#engineChosen = true;
        this.#callbacks.onEngineChange?.(event.currentTarget.value);
      });
    this.#root
      .querySelector("#devspace-ai-mode")
      ?.addEventListener("change", event => {
        this.#callbacks.onModeChange?.(event.currentTarget.value);
      });
    this.#root
      .querySelector("#devspace-ai-model")
      ?.addEventListener("change", event => {
        this.#callbacks.onModelChange?.(event.currentTarget.value.trim());
      });
    this.#root
      .querySelector("#devspace-ai-transcript")
      ?.addEventListener("scroll", event => {
        const element = event.currentTarget;
        this.#autoScroll =
          element.scrollHeight - element.scrollTop - element.clientHeight < 40;
      });
    this.#root
      .querySelector("[data-ai-resize]")
      ?.addEventListener("pointerdown", event => {
        event.preventDefault();
        this.#resizeState = {
          startX: event.screenX,
          startWidth: this.#panel.getBoundingClientRect().width,
        };
        event.currentTarget.setPointerCapture(event.pointerId);
      });
    this.#root
      .querySelector("[data-ai-resize]")
      ?.addEventListener("pointermove", event => {
        if (!this.#resizeState) {
          return;
        }
        const width = Math.max(
          320,
          Math.min(
            560,
            this.#resizeState.startWidth +
              this.#resizeState.startX -
              event.screenX
          )
        );
        this.setWidth(width);
      });
    this.#root
      .querySelector("[data-ai-resize]")
      ?.addEventListener("pointerup", event => {
        if (!this.#resizeState) {
          return;
        }
        const width = this.#panel.getBoundingClientRect().width;
        this.#resizeState = null;
        event.currentTarget.releasePointerCapture(event.pointerId);
        this.#callbacks.onResize?.(Math.round(width));
      });
  }

  #handleAction(action) {
    switch (action) {
      case "close":
        this.close();
        break;
      case "new-task":
        this.#state.messages = [];
        this.#state.tools = [];
        this.#state.approvals = [];
        this.#state.plan = [];
        this.#state.error = null;
        this.#state.busy = false;
        this.#state.status = "idle";
        this.#state.statusText = "Ready";
        this.#renderTranscript();
        this.#renderPlan();
        this.#renderActivity();
        this.#renderApproval();
        this.#renderEmpty();
        this.#renderStatus();
        this.#renderComposer();
        this.#renderActivityCount();
        this.#callbacks.onNewTask?.();
        this.focusComposer();
        break;
      case "refresh-context":
        this.#callbacks.onRefreshContext?.();
        break;
      case "refresh-engines":
        this.#callbacks.onRefreshEngines?.();
        break;
      case "send":
        this.#sendFromComposer();
        break;
      case "stop":
        this.#callbacks.onStop?.();
        break;
      case "open-settings":
        this.setView("context");
        break;
      case "open-data-folder":
        this.#callbacks.onOpenDataFolder?.();
        break;
      case "add-domain": {
        const input = this.#root?.querySelector("#devspace-ai-domain-input");
        const value = input?.value.trim();
        if (value) {
          this.#callbacks.onAddDomain?.(value);
          input.value = "";
        }
        break;
      }
      case "export-audit":
        this.#callbacks.onExportAudit?.();
        break;
      case "clear-audit":
        this.#callbacks.onClearAudit?.();
        break;
      case "clear-task":
        this.clearTask();
        this.#callbacks.onNewTask?.();
        break;
      default:
        break;
    }
  }

  #sendFromComposer() {
    const input = this.#root.querySelector("#devspace-ai-input");
    const prompt = input?.value.trim();
    if (!prompt || this.#state.busy) {
      return;
    }
    input.value = "";
    input.style.height = "auto";
    this.#sendPrompt(prompt);
  }

  #sendPrompt(prompt) {
    if (this.#state.busy) {
      return;
    }
    this.addMessage({ role: "user", text: prompt });
    this.setView("chat");
    this.#callbacks.onSend?.(prompt);
  }

  #render() {
    this.#renderEngines();
    this.#renderStatus();
    this.#renderContext();
    this.#renderTranscript();
    this.#renderEmpty();
    this.#renderComposer();
    this.#renderApproval();
    this.#renderActivity();
    this.#renderContextList();
    this.#renderActivityCount();
    this.#renderSetup();
    this.#renderPlan();
    this.#renderAudit();
    this.#renderAllowedDomains();
    this.#renderHistory();
  }

  #renderEngines() {
    const select = this.#root?.querySelector("#devspace-ai-engine-select");
    if (!select) {
      return;
    }
    if (!this.#state.health) {
      select.replaceChildren(
        createElement(this.#document, "option", {
          text:
            this.#state.harness === "starting"
              ? "Starting harness…"
              : "Checking engines…",
          attributes: { value: "" },
        })
      );
      select.disabled = true;
      const loadingLabel = this.#root.querySelector(
        "#devspace-ai-engine-label"
      );
      if (loadingLabel) {
        loadingLabel.textContent = "Checking engine…";
      }
      return;
    }
    const health = this.#state.health;
    const list =
      Array.isArray(health.providers) && health.providers.length
        ? health.providers
        : [
            health.engines?.claude,
            health.engines?.codex,
            health.engines?.local,
          ].filter(Boolean);
    select.replaceChildren();
    if (!list.length) {
      select.append(
        createElement(this.#document, "option", {
          text: "No engines found",
          attributes: { value: "" },
        })
      );
      select.disabled = true;
      return;
    }
    select.disabled = false;
    const isReady = engine =>
      engine.installed &&
      engine.signedIn &&
      engine.browserTools !== false &&
      !engine.error;
    for (const engine of list) {
      const option = createElement(this.#document, "option", {
        text: engine.label,
        attributes: { value: engine.id },
      });
      if (!isReady(engine)) {
        option.disabled = true;
        let suffix = "not ready";
        if (!engine.installed) {
          suffix = "not installed";
        } else if (engine.browserTools === false) {
          suffix = "not enabled";
        } else if (!engine.signedIn) {
          suffix = "sign in";
        }
        option.textContent = `${engine.label} — ${suffix}`;
      }
      select.append(option);
    }
    const selected = list.find(
      engine => engine.id === this.#state.engine && isReady(engine)
    );
    const fallback = list.find(isReady);
    const keepSelected =
      this.#engineChosen &&
      list.some(engine => engine.id === this.#state.engine);
    const value =
      selected?.id || (keepSelected ? this.#state.engine : fallback?.id) || "";
    if (value) {
      select.value = value;
      this.#state.engine = value;
    }
    const label = this.#root.querySelector("#devspace-ai-engine-label");
    if (label) {
      const engine = list.find(item => item.id === this.#state.engine);
      label.textContent = engine?.version
        ? `${engine.label} · ${engine.version}`
        : engine?.label || "No engine";
    }
    this.#renderModelOptions(list);
  }

  #renderModelOptions(list) {
    const datalist = this.#root?.querySelector("#devspace-ai-model-options");
    const input = this.#root?.querySelector("#devspace-ai-model");
    if (!datalist || !input) {
      return;
    }
    const provider = list.find(item => item.id === this.#state.engine);
    const suggestions = provider?.models?.length
      ? provider.models
      : MODEL_SUGGESTIONS[this.#state.engine] || [];
    datalist.replaceChildren();
    for (const model of suggestions) {
      datalist.append(
        createElement(this.#document, "option", {
          attributes: { value: model },
        })
      );
    }
    input.placeholder = suggestions.length ? "Auto model" : "Model";
    if (!input.value && this.#state.model) {
      input.value = this.#state.model;
    }
  }

  #renderStatus() {
    const dot = this.#root?.querySelector("#devspace-ai-dot");
    const text = this.#root?.querySelector("#devspace-ai-status");
    if (!dot || !text) {
      return;
    }
    dot.className = "devspace-ai-dot";
    if (this.#state.status === "working") {
      dot.classList.add("is-working");
      text.textContent = "Working";
    } else if (this.#state.status === "waiting") {
      dot.classList.add("is-waiting");
      text.textContent = "Waiting for approval";
    } else if (this.#state.error) {
      dot.classList.add("is-error");
      text.textContent = "Needs attention";
    } else {
      text.textContent = this.#state.statusText || "Ready";
    }
  }

  #renderContext() {
    const context = this.#state.context;
    const project = this.#root?.querySelector("#devspace-ai-project");
    const tab = this.#root?.querySelector("#devspace-ai-tab");
    if (project) {
      project.textContent = context?.projectName || "No project";
    }
    if (tab) {
      const title = context?.tabTitle || "No active tab";
      const host = context?.tabHost ? ` · ${context.tabHost}` : "";
      tab.textContent = `${title}${host}`;
    }
  }

  #renderScope() {
    const scope = this.#root?.querySelector("#devspace-ai-scope");
    if (scope) {
      scope.textContent = this.#state.context?.tabId ? "Current tab" : "No tab";
    }
  }

  #renderTranscript() {
    const transcript = this.#root?.querySelector("#devspace-ai-transcript");
    if (!transcript) {
      return;
    }
    transcript.replaceChildren();
    for (const message of this.#state.messages) {
      if (message.role === "tool") {
        transcript.append(this.#toolChip(message.tool));
        continue;
      }
      if (message.role === "done") {
        const done = createElement(this.#document, "div", {
          className: "devspace-ai-done",
          children: [
            createElement(this.#document, "span", {
              className: "devspace-ai-done-dot",
            }),
            createElement(this.#document, "span", {
              text: message.result?.costUsd
                ? `Task complete · $${Number(message.result.costUsd).toFixed(4)}`
                : "Task complete",
            }),
          ],
        });
        transcript.append(done);
        continue;
      }
      const bubble = createElement(this.#document, "div", {
        className: `devspace-ai-message devspace-ai-message-${message.role}`,
      });
      if (message.role === "assistant") {
        bubble.append(
          createElement(this.#document, "span", {
            className: "devspace-ai-message-mark",
            text: "AI",
          })
        );
      }
      const messageText = createElement(this.#document, "div", {
        className: "devspace-ai-message-text",
      });
      if (message.role === "assistant") {
        this.#renderRichText(messageText, message.text);
      } else {
        messageText.textContent = message.text;
      }
      bubble.append(messageText);
      if (message.hint) {
        bubble.append(
          createElement(this.#document, "span", {
            className: "devspace-ai-message-hint",
            text: message.hint,
          })
        );
      }
      transcript.append(bubble);
    }
    if (this.#autoScroll) {
      transcript.scrollTop = transcript.scrollHeight;
    }
  }

  #renderRichText(container, text) {
    const value = String(text ?? "");
    const pattern = /```([\s\S]*?)```|`([^`\n]+)`|\*\*([^*]+)\*\*/g;
    let last = 0;
    let match;
    while ((match = pattern.exec(value))) {
      if (match.index > last) {
        container.append(
          this.#document.createTextNode(value.slice(last, match.index))
        );
      }
      if (match[1] !== undefined) {
        const pre = createElement(this.#document, "pre", {
          className: "devspace-ai-code-block",
        });
        const code = createElement(this.#document, "code");
        code.textContent = match[1].replace(/^\n/, "");
        pre.append(code);
        container.append(pre);
      } else if (match[2] !== undefined) {
        const code = createElement(this.#document, "code", {
          className: "devspace-ai-inline-code",
          text: match[2],
        });
        container.append(code);
      } else if (match[3] !== undefined) {
        const strong = createElement(this.#document, "strong", {
          text: match[3],
        });
        container.append(strong);
      }
      last = pattern.lastIndex;
    }
    if (last < value.length) {
      container.append(this.#document.createTextNode(value.slice(last)));
    }
  }

  #toolChip(tool) {
    const status = tool.status || "running";
    const chip = createElement(this.#document, "div", {
      className: `devspace-ai-tool-chip is-${status}`,
      children: [
        createElement(this.#document, "span", {
          className: "devspace-ai-tool-dot",
        }),
        createElement(this.#document, "strong", {
          text: toolLabel(tool.name),
        }),
      ],
    });
    const summary = toolSummary(tool.name, tool.input);
    if (summary) {
      chip.append(
        createElement(this.#document, "span", {
          className: "devspace-ai-tool-summary",
          text: summary,
        })
      );
    }
    if (status === "failed" || status === "denied") {
      chip.append(
        createElement(this.#document, "span", {
          className: "devspace-ai-tool-state",
          text: status === "denied" ? "Denied" : "Failed",
        })
      );
    } else if (status === "done") {
      chip.append(
        createElement(this.#document, "span", {
          className: "devspace-ai-tool-state",
          text: "Done",
        })
      );
    }
    return chip;
  }

  #renderEmpty() {
    const empty = this.#root?.querySelector("#devspace-ai-empty");
    if (!empty) {
      return;
    }
    empty.hidden = !!this.#state.messages.length || this.#state.busy;
    this.#renderSetup();
  }

  #renderSetup() {
    const setup = this.#root?.querySelector("#devspace-ai-setup");
    const text = this.#root?.querySelector("#devspace-ai-setup-text");
    if (!setup || !text) {
      return;
    }
    const health = this.#state.health;
    if (!health) {
      setup.hidden = true;
      return;
    }
    const providers =
      Array.isArray(health.providers) && health.providers.length
        ? health.providers
        : Object.values(health.engines ?? {}).filter(Boolean);
    const ready = providers.some(
      engine =>
        engine.installed &&
        engine.signedIn &&
        engine.browserTools !== false &&
        !engine.error
    );
    setup.hidden = ready;
    if (ready) {
      return;
    }
    const notSignedIn = providers.find(
      engine => engine.installed && !engine.signedIn && engine.hint
    );
    const notEnabled = providers.find(
      engine => engine.installed && engine.browserTools === false
    );
    const missing = providers.find(engine => !engine.installed && engine.hint);
    if (notSignedIn) {
      text.textContent = `${notSignedIn.label}: ${notSignedIn.hint}`;
    } else if (notEnabled) {
      text.textContent = `${notEnabled.label}: ${
        notEnabled.hint || notEnabled.error
      }`;
    } else if (missing) {
      text.textContent = `${missing.label}: ${missing.hint}`;
    } else {
      text.textContent =
        "Install Claude Code, OpenAI Codex, Google Antigravity, Gemini CLI, or Ollama, sign in outside DEVSPACE, then check again. No DEVSPACE account is required.";
    }
  }

  #renderComposer() {
    const send = this.#root?.querySelector('[data-ai-action="send"]');
    const stop = this.#root?.querySelector('[data-ai-action="stop"]');
    const input = this.#root?.querySelector("#devspace-ai-input");
    if (send) {
      send.hidden = this.#state.busy;
      send.disabled = this.#state.busy;
    }
    if (stop) {
      stop.hidden = !this.#state.busy;
    }
    if (input) {
      input.disabled = this.#state.busy;
      input.placeholder = this.#state.busy
        ? "The agent is working…"
        : "Ask about this page or tell the agent what to do…";
    }
  }

  #renderApproval() {
    const card = this.#root?.querySelector("#devspace-ai-approval");
    if (!card) {
      return;
    }
    const approval = this.#state.approvals[0];
    card.hidden = !approval;
    if (!approval) {
      return;
    }
    const reason =
      approval.reason || "The agent wants to perform a browser action.";
    const elementText = approval.element?.text
      ? ` Element: <${approval.element.tag}> ${approval.element.text}`
      : "";
    card.querySelector("#devspace-ai-approval-reason").textContent =
      `${reason}${elementText}`;
    const domainButton = card.querySelector(
      '[data-ai-approval="allow_domain"]'
    );
    if (domainButton) {
      domainButton.disabled = !approval.domain;
      domainButton.title = approval.domain
        ? `Always allow ${approval.domain}`
        : "Always allow this site";
    }
    const target = approval.target;
    const navigation =
      approval.tool === "browser_navigate" ||
      approval.tool === "browser_tab_open";
    const destination = navigation
      ? approval.args?.url || ""
      : target?.url || "";
    card.querySelector("#devspace-ai-approval-target").textContent =
      navigation && destination
        ? `${target?.title || "Current tab"} → ${destination}`
        : destination;
    this.#state.status = "waiting";
    this.#state.busy = true;
    this.#renderStatus();
    this.#renderComposer();
  }

  #renderHistory() {
    const list = this.#root?.querySelector("#devspace-ai-history");
    const empty = this.#root?.querySelector("#devspace-ai-history-empty");
    if (!list || !empty) {
      return;
    }
    list.replaceChildren();
    empty.hidden = !!this.#state.history.length;
    for (const entry of this.#state.history) {
      const time = entry.startedAt
        ? new Date(entry.startedAt).toLocaleString([], {
            month: "short",
            day: "numeric",
            hour: "2-digit",
            minute: "2-digit",
          })
        : "";
      const status = entry.status || "running";
      const row = createElement(this.#document, "div", {
        className: `devspace-ai-history-row is-${status}`,
        children: [
          createElement(this.#document, "div", {
            className: "devspace-ai-history-head",
            children: [
              createElement(this.#document, "strong", {
                text: entry.engineLabel || entry.engine || "Engine",
              }),
              createElement(this.#document, "small", {
                text: `${time} · ${status}`,
              }),
            ],
          }),
          createElement(this.#document, "p", {
            text: String(entry.prompt || "").slice(0, 240),
          }),
          createElement(this.#document, "div", {
            className: "devspace-ai-history-actions",
            children: [
              createElement(this.#document, "button", {
                className:
                  "devspace-ai-button devspace-ai-button-small devspace-ai-button-primary",
                text: "Resume",
                attributes: { "data-ai-resume": entry.id },
              }),
            ],
          }),
        ],
      });
      list.append(row);
    }
  }

  #renderAllowedDomains() {
    const list = this.#root?.querySelector("#devspace-ai-domain-list");
    if (!list) {
      return;
    }
    list.replaceChildren();
    if (!this.#state.allowedDomains.length) {
      list.append(
        createElement(this.#document, "p", {
          className: "devspace-ai-domain-empty",
          text: "No allowed sites yet.",
        })
      );
      return;
    }
    for (const domain of this.#state.allowedDomains) {
      const row = createElement(this.#document, "div", {
        className: "devspace-ai-domain-row",
        children: [
          createElement(this.#document, "span", { text: domain }),
          createElement(this.#document, "button", {
            className: "devspace-ai-button devspace-ai-button-small",
            text: "Remove",
            attributes: {
              "data-ai-domain-remove": domain,
              "aria-label": `Remove ${domain}`,
            },
          }),
        ],
      });
      list.append(row);
    }
  }

  #renderPlan() {
    const list = this.#root?.querySelector("#devspace-ai-plan");
    const empty = this.#root?.querySelector("#devspace-ai-plan-empty");
    if (!list || !empty) {
      return;
    }
    list.replaceChildren();
    empty.hidden = !!this.#state.plan.length;
    for (const entry of this.#state.plan) {
      const status = entry.status || entry.state || "pending";
      const text =
        entry.content || entry.title || entry.text || entry.step || "Plan step";
      const row = createElement(this.#document, "div", {
        className: `devspace-ai-plan-row is-${status}`,
        children: [
          createElement(this.#document, "span", {
            className: "devspace-ai-plan-dot",
          }),
          createElement(this.#document, "span", {
            className: "devspace-ai-plan-text",
            text,
          }),
          createElement(this.#document, "small", {
            text: status,
          }),
        ],
      });
      list.append(row);
    }
  }

  #renderAudit() {
    const list = this.#root?.querySelector("#devspace-ai-audit");
    const empty = this.#root?.querySelector("#devspace-ai-audit-empty");
    if (!list || !empty) {
      return;
    }
    list.replaceChildren();
    const entries = [...this.#state.audit].reverse();
    const count = this.#root?.querySelector("#devspace-ai-audit-count");
    if (count) {
      count.textContent = `${this.#state.audit.length} action${
        this.#state.audit.length === 1 ? "" : "s"
      }`;
    }
    empty.hidden = !!entries.length;
    for (const entry of entries) {
      const time = entry.ts
        ? new Date(entry.ts).toLocaleTimeString([], {
            hour: "2-digit",
            minute: "2-digit",
            second: "2-digit",
          })
        : "";
      let duration = "";
      if (entry.durationMs !== undefined) {
        duration = `${entry.durationMs} ms`;
      } else if (entry.ok === false) {
        duration = "Failed";
      }
      const row = createElement(this.#document, "div", {
        className: `devspace-ai-audit-row ${
          entry.ok === false ? "is-failed" : ""
        }`,
        children: [
          createElement(this.#document, "small", {
            className: "devspace-ai-audit-time",
            text: time,
          }),
          createElement(this.#document, "strong", {
            text: toolLabel(entry.tool || "action"),
          }),
          createElement(this.#document, "span", {
            className: "devspace-ai-audit-decision",
            text: entry.decision || "auto",
          }),
          createElement(this.#document, "small", {
            className: "devspace-ai-audit-duration",
            text: duration,
          }),
        ],
      });
      list.append(row);
    }
  }

  #renderActivity() {
    const list = this.#root?.querySelector("#devspace-ai-activity");
    const empty = this.#root?.querySelector("#devspace-ai-activity-empty");
    if (!list || !empty) {
      return;
    }
    list.replaceChildren();
    empty.hidden = !!this.#state.tools.length;
    for (const tool of [...this.#state.tools].reverse()) {
      const row = createElement(this.#document, "div", {
        className: `devspace-ai-activity-row is-${tool.status || "running"}`,
      });
      row.append(
        createElement(this.#document, "span", {
          className: "devspace-ai-activity-dot",
        }),
        createElement(this.#document, "strong", {
          text: toolLabel(tool.name),
        })
      );
      const summary = toolSummary(tool.name, tool.input);
      if (summary) {
        row.append(
          createElement(this.#document, "span", {
            className: "devspace-ai-activity-summary",
            text: summary,
          })
        );
      }
      let duration = "";
      if (tool.finishedAt && tool.startedAt) {
        duration = `${Math.max(0, tool.finishedAt - tool.startedAt)} ms`;
      } else if (tool.status === "running") {
        duration = "Running";
      }
      row.append(
        createElement(this.#document, "span", {
          className: "devspace-ai-activity-time",
          text: duration,
        })
      );
      list.append(row);
    }
  }

  #renderActivityCount() {
    const count = this.#root?.querySelector("#devspace-ai-activity-count");
    if (count) {
      const pending =
        this.#state.tools.filter(tool => tool.status === "running").length +
        this.#state.approvals.length;
      count.textContent = String(this.#state.tools.length);
      count.classList.toggle("is-pending", pending > 0);
    }
  }

  #renderContextList() {
    const list = this.#root?.querySelector("#devspace-ai-context-list");
    if (!list) {
      return;
    }
    const context = this.#state.context;
    const health = this.#state.health;
    const providers =
      Array.isArray(health?.providers) && health.providers.length
        ? health.providers
        : Object.values(health?.engines ?? {}).filter(Boolean);
    const engine = providers.find(item => item.id === this.#state.engine);
    let engineStatus = "Not ready";
    if (engine?.error) {
      engineStatus = engine.error;
    } else if (!engine?.installed) {
      engineStatus = "Not installed";
    } else if (engine.browserTools === false) {
      engineStatus = "Not enabled";
    } else if (!engine.signedIn) {
      engineStatus = "Sign in required";
    } else {
      engineStatus = "Ready";
    }
    const rows = [
      ["Project", context?.projectName || "No project"],
      ["Active tab", context?.tabTitle || "No active tab"],
      ["URL", context?.tabUrl || "No URL"],
      ["Identity", context?.identityName || "Browser default"],
      ["Agent scope", context?.tabId ? "Current tab only" : "No tab"],
      ["Engine", engine?.label || this.#state.engine],
      ["Auth", engine?.authMethod || "—"],
      ["Engine status", engineStatus],
      ["Approval mode", this.#state.mode],
      ["Harness", this.#state.harness],
      ["Data folder", health?.dataDir || "Profile/devspace/ai"],
    ];
    list.replaceChildren();
    for (const [label, value] of rows) {
      const row = createElement(this.#document, "div", {
        className: "devspace-ai-context-row",
        children: [
          createElement(this.#document, "strong", { text: label }),
          createElement(this.#document, "span", { text: value }),
        ],
      });
      list.append(row);
    }
    const actions = createElement(this.#document, "div", {
      className: "devspace-ai-context-actions",
    });
    actions.append(
      createElement(this.#document, "button", {
        className: "devspace-ai-button",
        text: "Open data folder",
        attributes: { "data-ai-action": "open-data-folder" },
      }),
      createElement(this.#document, "button", {
        className: "devspace-ai-button",
        text: "Clear task",
        attributes: { "data-ai-action": "clear-task" },
      })
    );
    list.append(actions);
    if (engine?.hint && providerStatus(engine) !== "Ready") {
      list.append(
        createElement(this.#document, "p", {
          className: "devspace-ai-context-hint",
          text: engine.hint,
        })
      );
    }
    list.append(
      createElement(this.#document, "div", {
        className: "devspace-ai-provider-heading",
        text: "Providers",
      })
    );
    list.append(this.#createProviderList(providers));
  }

  #createProviderList(providers) {
    const list = createElement(this.#document, "div", {
      className: "devspace-ai-provider-list",
    });
    for (const provider of providers) {
      const status = providerStatus(provider);
      const row = createElement(this.#document, "div", {
        className: "devspace-ai-provider-row",
        children: [
          createElement(this.#document, "div", {
            className: "devspace-ai-provider-head",
            children: [
              createElement(this.#document, "strong", {
                text: provider.label,
              }),
              createElement(this.#document, "small", { text: status }),
            ],
          }),
        ],
      });
      if (status !== "Ready" && provider.hint) {
        row.append(
          createElement(this.#document, "p", {
            text: provider.hint,
          })
        );
      }
      list.append(row);
    }
    return list;
  }
}
