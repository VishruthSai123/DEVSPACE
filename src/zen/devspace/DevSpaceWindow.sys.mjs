/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

/* Static chrome templates in this file are constants; user-controlled strings
 * are inserted with textContent. */
/* eslint-disable no-unsanitized/method, no-unsanitized/property */

import {
  formatRelativeTime,
  groupDuplicateTabs,
  MAX_DESCRIPTION_LENGTH,
  PROJECT_COLORS,
  projectColorValue,
  normalizeProjectIcon,
  resourceCategoryLabel,
  RESOURCE_CATEGORIES,
  RESOURCE_CATEGORY_ICONS,
  normalizeState,
  sanitizeSnapshotUrl,
  sortResources,
} from "resource:///modules/zen/devspace/DevSpaceUtils.sys.mjs";

// The dashboard window is loaded with `global: "current"`, but project
// metadata must be a single parent-process instance shared by every browser
// window. Import the store without a window-global binding for that reason.
// eslint-disable-next-line mozilla/use-static-import
const { DEVSPACE_STATE_CHANGED, getDevSpaceStore } = ChromeUtils.importESModule(
  "resource:///modules/zen/devspace/DevSpaceStore.sys.mjs"
);

const { DevSpaceAIController } = ChromeUtils.importESModule(
  "resource:///modules/zen/devspace/ai/DevSpaceAIController.sys.mjs",
  { global: "current" }
);

const lazy = {};

ChromeUtils.defineESModuleGetters(lazy, {
  AddonManager: "resource://gre/modules/AddonManager.sys.mjs",
  ContextualIdentityService:
    "moz-src:///toolkit/components/contextualidentity/ContextualIdentityService.sys.mjs",
  PrivateBrowsingUtils: "resource://gre/modules/PrivateBrowsingUtils.sys.mjs",
  SessionStore:
    "moz-src:///browser/components/sessionstore/SessionStore.sys.mjs",
});

const DASHBOARD_IMAGE =
  "chrome://browser/content/zen-images/devspace/devspace-mark.svg";
const DASHBOARD_MARKUP = `
  <div class="devspace-shell">
    <div class="devspace-main">
      <header class="devspace-topbar">
        <nav class="devspace-breadcrumb" aria-label="DEVSPACE location">
          <img class="devspace-topbar-mark" src="${DASHBOARD_IMAGE}" alt="" />
          <strong>DEVSPACE</strong>
          <span class="devspace-breadcrumb-separator" aria-hidden="true">/</span>
          <span class="devspace-breadcrumb-current" aria-current="page">Project home</span>
        </nav>
        <div class="devspace-topbar-actions">
          <label class="devspace-search">
            <span class="devspace-search-icon" aria-hidden="true"></span>
            <input id="devspace-resource-filter" type="search" placeholder="Search or enter URL…" aria-label="Jump to a resource or enter a URL" autocomplete="off" spellcheck="false" />
            <kbd>Ctrl K</kbd>
          </label>
          <button class="devspace-button devspace-ai-toggle" id="devspace-ai-toggle" data-action="toggle-ai" title="DEVSPACE AI (Ctrl+Shift+A)" aria-pressed="false">
            <img class="devspace-icon" src="chrome://browser/skin/zen-icons/sparkles.svg" alt="" />
            AI
          </button>
          <button class="devspace-button devspace-button-primary" data-action="new-project">
            <img class="devspace-icon" src="chrome://browser/skin/zen-icons/plus.svg" alt="" />
            New project
          </button>
        </div>
      </header>
      <main class="devspace-content">
        <section class="devspace-empty-state" id="devspace-empty-state" hidden="true">
          <img src="${DASHBOARD_IMAGE}" alt="" />
          <h1 id="devspace-empty-title">No project for this workspace</h1>
          <p id="devspace-empty-description">Create a project to organize this workspace's resources, snapshots, and AI context.</p>
          <div class="devspace-empty-actions">
            <button class="devspace-button devspace-button-primary" data-action="new-project">New project</button>
            <button class="devspace-button" id="devspace-empty-recovery" data-action="open-recovery" hidden>Archived projects</button>
          </div>
        </section>
        <div id="devspace-project-content">
          <section class="devspace-hero" id="devspace-hero">
            <div class="devspace-hero-main">
              <div class="devspace-project-title-row">
                <span class="devspace-project-glyph" id="devspace-project-glyph" aria-hidden="true"></span>
                <div class="devspace-project-title-text">
                  <h1 id="devspace-project-name"></h1>
                  <div class="devspace-badges" id="devspace-project-badges"></div>
                  <p id="devspace-project-description" class="devspace-project-description"></p>
                </div>
              </div>
            </div>
            <div class="devspace-hero-actions">
              <button class="devspace-button" data-action="edit-project">
                <img class="devspace-icon" src="chrome://browser/skin/zen-icons/edit-theme.svg" alt="" />
                Edit
              </button>
              <button class="devspace-button" data-action="save-snapshot">
                <img class="devspace-icon" src="chrome://browser/skin/zen-icons/history.svg" alt="" />
                Snapshot
              </button>
              <button class="devspace-button" data-action="project-menu" title="Project actions" aria-label="Project actions">More</button>
            </div>
          </section>
          <div class="devspace-content-grid" id="devspace-content-grid">
            <section class="devspace-section devspace-resources-section" id="devspace-resources-section">
              <div class="devspace-section-heading">
                <div>
                  <h2>Resources</h2>
                  <p id="devspace-resource-summary"></p>
                </div>
                <button class="devspace-button devspace-button-primary" id="devspace-add-resource" data-action="add-resource">
                  <img class="devspace-icon" src="chrome://browser/skin/zen-icons/plus.svg" alt="" />
                  Add resource
                </button>
              </div>
              <section class="devspace-resource-empty-state" id="devspace-resource-empty-state" aria-labelledby="devspace-resource-empty-title" hidden="true">
                <span class="devspace-resource-empty-icon" aria-hidden="true">
                  <img src="chrome://browser/skin/zen-icons/selectable/globe.svg" alt="" />
                </span>
                <div class="devspace-resource-empty-copy">
                  <h3 id="devspace-resource-empty-title">Add your first resource</h3>
                  <p>Pin a GitHub repo, Vercel preview, localhost port, or documentation URL to this project.</p>
                </div>
                <div class="devspace-quick-connect">
                  <button class="devspace-quick-connect-button" data-action="add-resource" data-preset="github">
                    <img class="devspace-icon" src="chrome://browser/skin/zen-icons/selectable/code.svg" alt="" />
                    GitHub
                  </button>
                  <button class="devspace-quick-connect-button" data-action="add-resource" data-preset="vercel">
                    <img class="devspace-icon" src="chrome://browser/skin/zen-icons/selectable/globe.svg" alt="" />
                    Vercel
                  </button>
                  <button class="devspace-quick-connect-button" data-action="add-resource" data-preset="localhost">
                    <img class="devspace-icon" src="chrome://browser/skin/zen-icons/selectable/terminal.svg" alt="" />
                    localhost
                  </button>
                  <button class="devspace-quick-connect-button is-primary" data-action="add-resource" data-preset="custom">
                    <img class="devspace-icon" src="chrome://browser/skin/zen-icons/plus.svg" alt="" />
                    Custom URL
                  </button>
                </div>
              </section>
              <div class="devspace-resource-grid" id="devspace-resource-grid" hidden="true"></div>
            </section>
            <aside class="devspace-pulse" aria-label="Project pulse">
              <section class="devspace-section devspace-recent-section" id="devspace-recent-section">
                <div class="devspace-section-heading">
                  <div>
                    <h2>Recently opened</h2>
                    <p>Pick up where you left off.</p>
                  </div>
                </div>
                <div class="devspace-recent-list" id="devspace-recent-list"></div>
              </section>
              <section class="devspace-section devspace-workspace-section" id="devspace-workspace-section">
                <div class="devspace-section-heading">
                  <div>
                    <h2>Workspace</h2>
                    <p>Native state for the active workspace.</p>
                  </div>
                </div>
                <div class="devspace-pulse-list">
                  <button class="devspace-pulse-row" data-action="open-tab-manager" type="button">
                    <span>Tabs</span>
                    <small id="devspace-tabs-summary">No tabs</small>
                    <img class="devspace-pulse-chevron" src="chrome://browser/skin/zen-icons/arrow-right.svg" alt="" />
                  </button>
                  <button class="devspace-pulse-row" data-action="open-identities" type="button">
                    <span>Identity</span>
                    <small id="devspace-identities-summary">Browser default</small>
                    <img class="devspace-pulse-chevron" src="chrome://browser/skin/zen-icons/arrow-right.svg" alt="" />
                  </button>
                  <button class="devspace-pulse-row" data-action="open-snapshots" type="button">
                    <span>Snapshots</span>
                    <small id="devspace-snapshots-summary">No snapshots</small>
                    <img class="devspace-pulse-chevron" src="chrome://browser/skin/zen-icons/arrow-right.svg" alt="" />
                  </button>
                </div>
                <div class="devspace-latest-snapshot" id="devspace-latest-snapshot" hidden="true">
                  <div class="devspace-latest-snapshot-copy">
                    <strong>Latest snapshot</strong>
                    <small id="devspace-latest-snapshot-meta"></small>
                  </div>
                  <button class="devspace-button devspace-button-small" data-action="restore-latest-snapshot" type="button">
                    <img class="devspace-icon" src="chrome://browser/skin/zen-icons/arrow-rotate-anticlockwise.svg" alt="" />
                    Restore
                  </button>
                </div>
              </section>
              <section class="devspace-section devspace-ai-activity-section" id="devspace-ai-activity-section">
                <div class="devspace-section-heading">
                  <div>
                    <h2>AI activity</h2>
                    <p>Project-scoped receipts and saved Flows.</p>
                  </div>
                </div>
                <div class="devspace-ai-activity-card">
                  <div class="devspace-ai-activity-copy">
                    <strong id="devspace-ai-activity-summary">Open AI to run tasks for this project.</strong>
                    <small id="devspace-ai-activity-detail"></small>
                  </div>
                  <button class="devspace-button devspace-button-small" data-action="toggle-ai" type="button">Open AI</button>
                </div>
              </section>
            </aside>
          </div>
        </div>
      </main>
    </div>
  </div>
`;

const OVERLAY_MARKUP = `
  <div class="devspace-modal-layer" id="devspace-modal-layer" hidden="true">
    <div class="devspace-modal-backdrop"></div>
    <section class="devspace-modal" role="dialog" aria-modal="true" aria-labelledby="devspace-modal-title">
      <header class="devspace-modal-header">
        <div>
          <h2 id="devspace-modal-title"></h2>
          <p id="devspace-modal-subtitle"></p>
        </div>
        <button class="devspace-icon-button devspace-modal-close" aria-label="Close dialog">
          <img class="devspace-icon" src="chrome://browser/skin/zen-icons/close.svg" alt="" />
        </button>
      </header>
      <div class="devspace-modal-body" id="devspace-modal-body"></div>
      <footer class="devspace-modal-footer" id="devspace-modal-footer"></footer>
    </section>
  </div>
  <div class="devspace-confirm-layer" id="devspace-confirm-layer" hidden="true">
    <div class="devspace-modal-backdrop" data-confirm-dismiss="true"></div>
    <section class="devspace-confirm" role="alertdialog" aria-modal="true" aria-labelledby="devspace-confirm-title">
      <h2 id="devspace-confirm-title"></h2>
      <p id="devspace-confirm-body"></p>
      <footer>
        <button class="devspace-button devspace-button-ghost" data-confirm-cancel="true" type="button">Cancel</button>
        <button class="devspace-button devspace-button-primary" data-confirm-accept="true" type="button">Confirm</button>
      </footer>
    </section>
  </div>
  <div class="devspace-toast-stack" id="devspace-toast-stack" aria-live="polite"></div>
`;

function createElement(doc, tag, options = {}) {
  const element = doc.createElement(tag);
  if (options.className) {
    element.className = options.className;
  }
  if (options.text !== undefined) {
    element.textContent = options.text;
  }
  if (options.attributes) {
    for (const [attributeName, value] of Object.entries(options.attributes)) {
      if (value !== null && value !== undefined && value !== false) {
        element.setAttribute(attributeName, String(value));
      }
    }
  }
  if (options.dataset) {
    for (const [datasetName, value] of Object.entries(options.dataset)) {
      element.dataset[datasetName] = String(value);
    }
  }
  if (options.style) {
    Object.assign(element.style, options.style);
  }
  for (const child of options.children ?? []) {
    if (child) {
      element.append(child);
    }
  }
  return element;
}

function appendMarkup(document, target, markup) {
  const parsed = new DOMParser().parseFromString(
    `<body>${markup}</body>`,
    "text/html"
  );
  for (const child of [...parsed.body.childNodes]) {
    target.append(document.importNode(child, true));
  }
}

function iconImage(document, src, className = "devspace-icon") {
  const image = createElement(document, "img", {
    className,
    attributes: { src, alt: "" },
  });
  return image;
}

function zenIcon(document, name, className = "devspace-icon") {
  return iconImage(
    document,
    `chrome://browser/skin/zen-icons/${name}.svg`,
    className
  );
}

function projectDisplayGlyph(project) {
  const icon = normalizeProjectIcon(project?.icon);
  if (icon !== "\u25c6") {
    return icon;
  }
  return (project?.name?.trim()?.[0] || "\u2022").toUpperCase();
}

const RESOURCE_PRESETS = Object.freeze({
  github: {
    name: "GitHub",
    url: "https://github.com",
    category: "source-code",
  },
  vercel: {
    name: "Vercel",
    url: "https://vercel.com",
    category: "deployment",
  },
  localhost: {
    name: "Localhost",
    url: "http://localhost:3000",
    category: "local-development",
  },
  custom: {
    name: "",
    url: "",
    category: "other",
  },
});

function resourcePreset(id) {
  return id ? RESOURCE_PRESETS[id] || null : null;
}

function normalizeOmniboxUrl(value) {
  const input = String(value || "").trim();
  if (!input || /\s/.test(input)) {
    return null;
  }
  let candidate = input;
  if (!/^[a-z][a-z0-9+.-]*:/i.test(candidate)) {
    candidate = /^(localhost|127\.0\.0\.1|\[::1\])(?::\d+)?(?:\/|$)/i.test(
      candidate
    )
      ? `http://${candidate}`
      : `https://${candidate}`;
  }
  try {
    const url = new URL(candidate);
    if (
      (url.protocol !== "http:" && url.protocol !== "https:") ||
      url.username ||
      url.password
    ) {
      return null;
    }
    return url.href;
  } catch {
    return null;
  }
}

function tabURI(tab) {
  try {
    return tab?.linkedBrowser?.currentURI?.spec ?? "";
  } catch {
    return "";
  }
}

function tabLabel(tab) {
  return (
    tab?.label || tab?.getAttribute("label") || tabURI(tab) || "Untitled tab"
  );
}

function tabContainerId(tab) {
  const value = Number(tab?.getAttribute("usercontextid"));
  return Number.isInteger(value) && value > 0 ? value : 0;
}

function formatBytes(bytes) {
  if (!Number.isFinite(bytes) || bytes < 0) {
    return "Unavailable";
  }
  const units = ["B", "KB", "MB", "GB"];
  let value = bytes;
  let unit = 0;
  while (value >= 1024 && unit < units.length - 1) {
    value /= 1024;
    unit++;
  }
  return `${value.toFixed(value >= 10 || unit === 0 ? 0 : 1)} ${units[unit]}`;
}

/**
 * Per-window DEVSPACE controller. It extends Zen's workspace, container, tab and
 * session facilities; it does not maintain a parallel browser engine or tab
 * model.
 */
export class DevSpaceWindow {
  #store = getDevSpaceStore();
  #initialized = false;
  #private = false;
  #destroyed = false;
  #dashboard = null;
  #overlayRoot = null;
  #sidebarButton = null;
  #aiSidebarButton = null;
  #modalState = null;
  #tabManagerState = null;
  #confirmState = null;
  #navigationTracker = new WeakMap();
  #snapshotRefreshTimer = null;
  #shutdownSnapshotDone = false;
  #renderQueued = false;
  #autoSnapshotTimer = null;
  #onTabsProgress = null;
  #layoutObserver = null;
  #layoutAttributeObserver = null;
  #dashboardBoundsFrame = 0;
  #bound = false;
  #ai = null;
  #reconcileTimer = null;
  #reconcileChain = Promise.resolve();
  #reconcileGeneration = 0;
  #workspaceMutationChain = Promise.resolve();
  #archivedNoticeIds = new Set();

  constructor(browserWindow) {
    this.window = browserWindow;
    this.document = browserWindow.document;
  }

  get store() {
    return this.#store;
  }

  get ai() {
    return this.#ai;
  }

  get initialized() {
    return this.#initialized;
  }

  async init() {
    if (this.#initialized || this.#destroyed) {
      return;
    }
    if (lazy.PrivateBrowsingUtils.isWindowPrivate(this.window)) {
      this.#private = true;
      return;
    }
    if (
      this.document.documentElement.hasAttribute("zen-little-window") ||
      !this.window.gZenWorkspaces?.workspaceEnabled
    ) {
      return;
    }
    await this.#store.init();
    if (this.window.closed || this.#destroyed) {
      return;
    }
    this.#buildChrome();
    this.#bindEvents();
    try {
      this.#ai = new DevSpaceAIController(this.window, this);
      await this.#ai.init();
    } catch (error) {
      console.error("DEVSPACE AI: initialization failed", error);
      this.#ai = null;
    }
    await this.#syncBrowserState();
    this.#initialized = true;
    this.#updateDashboard();
    this.#renderChrome();
    this.#scheduleLastProjectRestore();
    this.#scheduleRecoveryCheck();
    this.#startAutoSnapshots();
  }

  destroy() {
    if (this.#destroyed) {
      return;
    }
    this.#destroyed = true;
    this.window.clearTimeout(this.#snapshotRefreshTimer);
    this.window.clearTimeout(this.#reconcileTimer);
    this.#reconcileTimer = null;
    this.window.clearInterval(this.#autoSnapshotTimer);
    this.window.cancelAnimationFrame(this.#dashboardBoundsFrame);
    this.#dashboardBoundsFrame = 0;
    this.#layoutObserver?.disconnect();
    this.#layoutObserver = null;
    this.#layoutAttributeObserver?.disconnect();
    this.#layoutAttributeObserver = null;
    this.window.removeEventListener("resize", this.#onWindowResize);
    this.#ai?.destroy();
    this.#ai = null;
    this.#store.flush().catch(() => {});
    if (this.#onTabsProgress) {
      this.window.gBrowser.removeTabsProgressListener(this.#onTabsProgress);
    }
    Services.obs.removeObserver(this.#observer, DEVSPACE_STATE_CHANGED);
    Services.obs.removeObserver(
      this.#shutdownObserver,
      "quit-application-granted"
    );
    for (const topic of [
      "contextual-identity-created",
      "contextual-identity-updated",
      "contextual-identity-deleted",
    ]) {
      Services.obs.removeObserver(this.#identityObserver, topic);
    }
  }

  #observer = {
    observe: () => this.#queueRender(),
  };

  #identityObserver = {
    observe: () => {
      if (!this.#initialized) {
        return;
      }
      this.#syncIdentities();
      this.#reconcileNow("identities").catch(error =>
        console.error("DEVSPACE: identity sync failed", error)
      );
    },
  };

  #shutdownObserver = {
    observe: () => {
      if (
        !this.#shutdownSnapshotDone &&
        this.#store.getSettings().autoSnapshot
      ) {
        this.#shutdownSnapshotDone = true;
        const project = this.#currentProject();
        if (project) {
          this.saveProjectSnapshot(project, "shutdown");
        }
      }
      this.#store.markCleanShutdown();
      this.#store.flush().catch(() => {});
    },
  };

  #buildChrome() {
    const doc = this.document;
    const footButtons = doc.getElementById("zen-sidebar-foot-buttons");
    if (footButtons) {
      const button = doc.createXULElement("toolbarbutton");
      button.id = "devspace-sidebar-button";
      button.className =
        "toolbarbutton-1 chromeclass-toolbar-additional zen-sidebar-action-button";
      button.setAttribute("removable", "false");
      button.setAttribute("aria-label", "Open DEVSPACE Home");
      button.setAttribute("tooltiptext", "Open DEVSPACE Home");
      const mark = createElement(doc, "img", {
        className: "devspace-sidebar-mark",
        attributes: { src: DASHBOARD_IMAGE, alt: "" },
      });
      const label = createElement(doc, "span", {
        className: "devspace-sidebar-project-label",
        text: "DEVSPACE",
      });
      button.append(mark, label);
      const createNew = doc.getElementById("zen-create-new-button");
      footButtons.insertBefore(button, createNew ?? null);
      this.#sidebarButton = button;

      const aiButton = doc.createXULElement("toolbarbutton");
      aiButton.id = "devspace-ai-sidebar-button";
      aiButton.className =
        "toolbarbutton-1 chromeclass-toolbar-additional zen-sidebar-action-button";
      aiButton.setAttribute("removable", "false");
      aiButton.setAttribute("aria-label", "DEVSPACE AI");
      aiButton.setAttribute("tooltiptext", "DEVSPACE AI");
      aiButton.append(
        createElement(doc, "img", {
          className: "devspace-sidebar-mark",
          attributes: {
            src: "chrome://browser/skin/zen-icons/sparkles.svg",
            alt: "",
          },
        })
      );
      aiButton.addEventListener("click", event => {
        event.preventDefault();
        this.toggleAI();
      });
      footButtons.insertBefore(aiButton, createNew ?? null);
      this.#aiSidebarButton = aiButton;
    }

    const tabbox = doc.getElementById("tabbrowser-tabbox");
    if (!tabbox) {
      console.error("DEVSPACE: tabbrowser-tabbox was not found");
      return;
    }
    const dashboard = createElement(doc, "div", {
      className: "devspace-dashboard",
      attributes: {
        id: "devspace-dashboard",
        hidden: true,
        "data-devspace-window": "true",
      },
    });
    appendMarkup(doc, dashboard, DASHBOARD_MARKUP);
    tabbox.append(dashboard);
    this.#dashboard = dashboard;

    const overlay = createElement(doc, "div", {
      className: "devspace-overlay-root",
      attributes: { id: "devspace-overlay-root" },
    });
    appendMarkup(doc, overlay, OVERLAY_MARKUP);
    doc.getElementById("browser").append(overlay);
    this.#overlayRoot = overlay;
    this.#mountAISidebar(doc);
  }

  #mountAISidebar(doc) {
    const wrapper = doc.getElementById("zen-tabbox-wrapper");
    const browser = doc.getElementById("browser");
    const parent = wrapper ?? browser;
    if (!parent || doc.getElementById("devspace-ai-box")) {
      return;
    }
    const splitter = doc.createXULElement("splitter");
    splitter.id = "devspace-ai-splitter";
    splitter.className = "chromeclass-extrachrome sidebar-splitter";
    splitter.setAttribute("resizebefore", "none");
    splitter.setAttribute("resizeafter", "none");
    splitter.setAttribute("collapsed", "true");
    splitter.setAttribute("role", "separator");
    splitter.setAttribute("tabindex", "0");
    splitter.setAttribute("aria-orientation", "vertical");
    splitter.setAttribute("aria-controls", "devspace-ai-box");
    splitter.setAttribute("aria-label", "Resize DEVSPACE AI sidebar");
    splitter.setAttribute("aria-valuemin", "320");
    splitter.setAttribute("aria-valuemax", "560");

    const box = doc.createElement("div");
    box.id = "devspace-ai-box";
    box.className =
      "chromeclass-extrachrome devspace-ai-right-sidebar is-collapsed";

    const host = doc.createElement("div");
    host.id = "devspace-ai-host";
    box.append(host);

    if (wrapper) {
      const anchor = doc.getElementById("ai-window-splitter");
      wrapper.insertBefore(splitter, anchor);
      wrapper.insertBefore(box, anchor);
    } else {
      parent.append(splitter, box);
    }
  }

  #queueDashboardBounds() {
    if (this.#destroyed || this.#dashboardBoundsFrame) {
      return;
    }
    this.#dashboardBoundsFrame = this.window.requestAnimationFrame(() => {
      this.#dashboardBoundsFrame = 0;
      this.#syncDashboardBounds();
    });
  }

  #syncDashboardBounds() {
    if (this.#destroyed) {
      return;
    }
    const dashboard = this.#dashboard;
    const tabbox = this.document.getElementById("tabbrowser-tabbox");
    const toolbox = this.document.getElementById("navigator-toolbox");
    if (!dashboard || !tabbox || !toolbox) {
      return;
    }
    const tabRect = tabbox.getBoundingClientRect();
    const toolboxRect = toolbox.getBoundingClientRect();
    const sidebarOnRight =
      this.document.documentElement.hasAttribute("zen-right-side");
    let start = 0;
    let end = 0;
    if (toolboxRect.width > 0 && toolboxRect.height > 0) {
      if (sidebarOnRight) {
        end = Math.max(0, tabRect.right - toolboxRect.left);
      } else {
        start = Math.max(0, toolboxRect.right - tabRect.left);
      }
    }
    start = start > 1 ? start : 0;
    end = end > 1 ? end : 0;
    const width = Math.max(0, tabRect.width - start - end);
    dashboard.style.left = `${start}px`;
    dashboard.style.right = "auto";
    dashboard.style.width = `${width}px`;
    this.#ai?.syncLayout();
  }

  #syncCompactSidebar() {
    const dashboard = this.#dashboard;
    const root = this.document.documentElement;
    const toolbox = this.document.getElementById("navigator-toolbox");
    if (!dashboard || dashboard.hidden || !toolbox) {
      return;
    }
    if (root.getAttribute("zen-compact-mode") !== "true") {
      return;
    }
    // An empty tab keeps the Zen sidebar forced open. DEVSPACE owns that tab
    // while the dashboard is shown, so clear the marker and let compact mode
    // slide the sidebar away.
    if (toolbox.hasAttribute("zen-has-empty-tab")) {
      toolbox.removeAttribute("zen-has-empty-tab");
    }
    if (root.hasAttribute("zen-sidebar-expanded")) {
      this.window.gZenVerticalTabsManager?.toggleExpand();
    }
  }

  #onWindowResize = () => this.#queueDashboardBounds();

  #bindEvents() {
    if (this.#bound) {
      return;
    }
    this.#bound = true;
    this.#sidebarButton?.addEventListener("click", event => {
      event.preventDefault();
      this.openDashboard();
    });
    this.#dashboard?.addEventListener("click", event =>
      this.#onDashboardClick(event)
    );
    this.#dashboard
      ?.querySelector("#devspace-resource-filter")
      ?.addEventListener("input", () => this.#renderDashboard());
    this.#dashboard
      ?.querySelector("#devspace-resource-filter")
      ?.addEventListener("keydown", event => {
        if (event.key === "Enter") {
          event.preventDefault();
          this.#openOmniboxValue();
        } else if (event.key === "Escape") {
          event.currentTarget.value = "";
          event.currentTarget.blur();
          this.#renderDashboard();
        }
      });

    this.#overlayRoot
      ?.querySelector("#devspace-confirm-layer")
      ?.addEventListener("click", event => {
        if (event.target.closest("[data-confirm-accept]")) {
          this.#settleConfirm(true);
        } else if (
          event.target.closest("[data-confirm-cancel]") ||
          event.target.closest("[data-confirm-dismiss]")
        ) {
          this.#settleConfirm(false);
        }
      });

    this.document.addEventListener(
      "keydown",
      event => this.#onKeyDown(event),
      true
    );

    this.window.gBrowser.tabContainer.addEventListener("TabSelect", () => {
      this.#queueRender();
      this.#updateDashboard();
    });
    this.window.gBrowser.tabContainer.addEventListener("TabOpen", () =>
      this.#queueTabManagerRefresh()
    );
    this.window.gBrowser.tabContainer.addEventListener("TabClose", () =>
      this.#queueTabManagerRefresh()
    );
    this.window.gBrowser.tabContainer.addEventListener(
      "TabAttrModified",
      () => {
        this.#queueTabManagerRefresh();
        this.#ai?.setContext(this.getAIContext());
      }
    );
    this.window.addEventListener("ZenWorkspaceDataChanged", () =>
      this.#scheduleReconcile("workspace-event")
    );
    this.window.addEventListener("ZenWorkspacesUIUpdate", () =>
      this.#scheduleReconcile("workspace-ui-update")
    );
    this.window.addEventListener("resize", this.#onWindowResize);
    if (this.window.ResizeObserver) {
      this.#layoutObserver = new this.window.ResizeObserver(() =>
        this.#queueDashboardBounds()
      );
      for (const id of ["navigator-toolbox", "tabbrowser-tabbox"]) {
        const element = this.document.getElementById(id);
        if (element) {
          this.#layoutObserver.observe(element);
        }
      }
    }
    if (this.window.MutationObserver) {
      this.#layoutAttributeObserver = new this.window.MutationObserver(
        records => {
          if (
            records.some(record => record.attributeName === "zen-compact-mode")
          ) {
            this.#syncCompactSidebar();
          }
          this.#queueDashboardBounds();
        }
      );
      this.#layoutAttributeObserver.observe(this.document.documentElement, {
        attributes: true,
        attributeFilter: [
          "zen-sidebar-expanded",
          "zen-compact-mode",
          "zen-right-side",
        ],
      });
    }
    this.#queueDashboardBounds();
    this.window.addEventListener("unload", () => this.destroy(), {
      once: true,
    });

    this.#onTabsProgress = {
      onLocationChange: (browser, webProgress, request, uri) => {
        this.#recordNavigation(browser, uri);
        this.#updateDashboard();
      },
    };
    this.window.gBrowser.addTabsProgressListener(this.#onTabsProgress);

    Services.obs.addObserver(this.#observer, DEVSPACE_STATE_CHANGED);
    Services.obs.addObserver(
      this.#shutdownObserver,
      "quit-application-granted"
    );
    for (const topic of [
      "contextual-identity-created",
      "contextual-identity-updated",
      "contextual-identity-deleted",
    ]) {
      Services.obs.addObserver(this.#identityObserver, topic);
    }
    this.document
      .getElementById("cmd_devspaceCommandCenter")
      ?.addEventListener("command", () => this.openCommandCenter());
    this.document
      .getElementById("cmd_devspaceOpenDashboard")
      ?.addEventListener("command", () => this.openDashboard());
  }

  #onKeyDown(event) {
    if (event.defaultPrevented) {
      return;
    }
    const accel =
      Services.appinfo.OS === "Darwin" ? event.metaKey : event.ctrlKey;
    if (accel && event.shiftKey && event.key.toLowerCase() === "a") {
      event.preventDefault();
      this.toggleAI();
      return;
    }
    if (accel && event.key.toLowerCase() === "k" && !event.shiftKey) {
      const target = event.target;
      const editing = !!target?.closest?.(
        "input, textarea, [contenteditable='true'], [contenteditable='']"
      );
      // Only claim Ctrl+K when the DEVSPACE dashboard is on screen. Otherwise
      // Firefox's own search shortcut keeps working.
      if (!editing && this.#dashboard && !this.#dashboard.hidden) {
        event.preventDefault();
        this.#focusDashboardSearch();
      }
    }
    if (event.key === "Escape") {
      if (this.#confirmState) {
        event.preventDefault();
        this.#settleConfirm(false);
        return;
      }
      if (this.#modalState) {
        event.preventDefault();
        this.#closeModal();
        return;
      }
      if (this.#ai?.panel?.isOpen) {
        event.preventDefault();
        this.#ai.close();
      }
    }
  }

  #onDashboardClick(event) {
    const button = event.target.closest("[data-action]");
    if (!button || !this.#dashboard.contains(button)) {
      return;
    }
    event.preventDefault();
    const action = button.dataset.action;
    const project = this.#currentProject();
    switch (action) {
      case "focus-search":
        this.#focusDashboardSearch();
        break;
      case "new-project":
        this.#showProjectDialog();
        break;
      case "open-recovery":
        this.openRecoveryManager();
        break;
      case "toggle-ai":
        this.toggleAI();
        break;
      case "edit-project":
        if (project) {
          this.#showProjectDialog(project);
        }
        break;
      case "add-resource":
        if (project) {
          this.#showResourceDialog(
            project,
            null,
            button.dataset.preset || null
          );
        }
        break;
      case "save-snapshot":
        this.saveProjectSnapshot(project, "manual");
        break;
      case "restore-latest-snapshot": {
        const snapshot = project
          ? this.#store.getLatestSnapshot(project.id)
          : null;
        if (project && snapshot) {
          this.restoreSnapshot(project, snapshot);
        }
        break;
      }
      case "open-tab-manager":
        this.openTabManager();
        break;
      case "open-identities":
        this.openIdentityManager();
        break;
      case "open-snapshots":
        this.openSnapshotManager();
        break;
      case "project-menu":
        this.#showProjectActions(project);
        break;
      case "resource-menu":
        this.#showResourceActions(project, button.dataset.resourceId);
        break;
      case "edit-resource":
        this.#showResourceDialog(project, button.dataset.resourceId);
        break;
      case "delete-resource":
        this.#deleteResource(project, button.dataset.resourceId);
        break;
      case "open-resource":
        this.openResource(button.dataset.projectId, button.dataset.resourceId);
        break;
      case "open-resource-with":
        this.#showIdentityPicker(
          button.dataset.projectId,
          button.dataset.resourceId
        );
        break;
      case "toggle-resource-pin":
        this.#toggleResourcePin(
          button.dataset.projectId,
          button.dataset.resourceId
        );
        break;
      case "move-resource-up":
      case "move-resource-down":
        this.#moveResource(
          button.dataset.projectId,
          button.dataset.resourceId,
          action === "move-resource-up" ? -1 : 1
        );
        break;
      default:
        break;
    }
  }

  #recordNavigation(browser, uri) {
    const tab = this.window.gBrowser.getTabForBrowser?.(browser);
    if (!tab || !uri) {
      return;
    }
    let url;
    try {
      if (!uri.schemeIs("http") && !uri.schemeIs("https")) {
        return;
      }
      url = uri.spec;
    } catch {
      return;
    }
    const now = Date.now();
    let tracker = this.#navigationTracker.get(tab);
    if (!tracker || tracker.url !== url || now - tracker.firstAt > 7000) {
      tracker = { url, count: 1, firstAt: now, warned: false };
      this.#navigationTracker.set(tab, tracker);
      return;
    }
    tracker.count++;
    if (tracker.count < 5 || tracker.warned) {
      return;
    }
    tracker.warned = true;
    this.#showRedirectWarning(tab, url);
  }

  #showRedirectWarning(tab, url) {
    const stack = this.#overlayRoot?.querySelector("#devspace-toast-stack");
    if (!stack || tab !== this.window.gBrowser.selectedTab) {
      return;
    }
    const toast = createElement(this.document, "div", {
      className: "devspace-toast devspace-toast-warning",
      attributes: { role: "alert" },
      children: [
        createElement(this.document, "span", {
          text: "Repeated navigation to the same address. This can be a redirect loop.",
          attributes: { title: url },
        }),
      ],
    });
    const stopButton = createElement(this.document, "button", {
      className: "devspace-toast-action",
      attributes: { type: "button" },
      text: "Stop loading",
    });
    stopButton.addEventListener("click", () => {
      if (tab === this.window.gBrowser.selectedTab) {
        this.window.gBrowser.stop();
      }
      toast.remove();
    });
    const dismiss = createElement(this.document, "button", {
      className: "devspace-icon-button",
      attributes: { type: "button", "aria-label": "Dismiss warning" },
      children: [zenIcon(this.document, "close", "devspace-icon")],
    });
    dismiss.addEventListener("click", () => toast.remove());
    toast.append(stopButton, dismiss);
    stack.append(toast);
    this.window.setTimeout(() => toast.remove(), 10000);
  }

  #queueRender() {
    if (this.#renderQueued) {
      return;
    }
    this.#renderQueued = true;
    this.window.requestAnimationFrame(() => {
      this.#renderQueued = false;
      this.#renderChrome();
    });
  }

  #renderChrome() {
    if (!this.#initialized || this.#destroyed) {
      return;
    }
    this.#renderDashboard();
    this.#updateSidebarButton();
  }

  #updateSidebarButton() {
    if (!this.#sidebarButton) {
      return;
    }
    const project = this.#currentProject();
    const label = project?.name ?? "DEVSPACE";
    this.#sidebarButton.setAttribute(
      "tooltiptext",
      `DEVSPACE · ${label} · Open Project Home`
    );
    this.#sidebarButton.setAttribute(
      "aria-label",
      `DEVSPACE · ${label} · Open Project Home`
    );
    const labelElement = this.#sidebarButton.querySelector(
      ".devspace-sidebar-project-label"
    );
    if (labelElement) {
      labelElement.textContent = project?.name ?? "DEVSPACE";
    }
    if (project) {
      this.#sidebarButton.style.setProperty(
        "--devspace-project-color",
        projectColorValue(project.color)
      );
    }
  }

  // eslint-disable-next-line complexity
  #renderDashboard() {
    const dashboard = this.#dashboard;
    if (!dashboard) {
      return;
    }
    const state = this.#store.getState();
    const project = this.#currentProject();
    const empty = dashboard.querySelector("#devspace-empty-state");
    const content = dashboard.querySelector("#devspace-project-content");
    empty.hidden = !!project;
    content.hidden = !project;
    if (!project) {
      const workspace = this.#currentWorkspace();
      const archived = state.projects.filter(item => item.archivedAt);
      dashboard.querySelector("#devspace-empty-title").textContent = workspace
        ? "No project for this workspace"
        : "No active workspace";
      dashboard.querySelector("#devspace-empty-description").textContent =
        workspace
          ? "This workspace is not linked to a DEVSPACE project yet. Create a project to add resources, snapshots, and AI context."
          : "Create or select a Zen workspace, then open DEVSPACE Home to organize its project.";
      const recoveryButton = dashboard.querySelector(
        "#devspace-empty-recovery"
      );
      recoveryButton.hidden = !archived.length;
      recoveryButton.textContent = `Archived projects (${archived.length})`;
      return;
    }

    const color = projectColorValue(project.color);
    dashboard.style.setProperty("--devspace-active-project", color);
    const glyph = dashboard.querySelector("#devspace-project-glyph");
    glyph.textContent = projectDisplayGlyph(project);
    glyph.style.setProperty("--devspace-project-color", color);
    glyph.title = project.name;
    dashboard.querySelector("#devspace-project-name").textContent =
      project.name;
    const description = dashboard.querySelector(
      "#devspace-project-description"
    );
    description.textContent = project.description || "";
    description.hidden = !project.description;

    const workspace = this.#workspaceForProject(project);
    const tabs = this.#projectTabs(project);
    const badges = dashboard.querySelector("#devspace-project-badges");
    badges.replaceChildren();
    if (!workspace) {
      badges.append(this.#badge("Workspace needs repair", "warn"));
    } else {
      badges.append(this.#badge("Workspace linked", "linked"));
    }
    badges.append(
      this.#identityBadge(project.defaultIdentityId),
      this.#badge(`${tabs.length} tab${tabs.length === 1 ? "" : "s"}`, "count")
    );

    const resources = sortResources(
      state.resources.filter(resource => resource.projectId === project.id)
    );
    const recent = this.#store.getRecentResources(project.id);
    const hasResources = !!resources.length;
    const resourceEmpty = dashboard.querySelector(
      "#devspace-resource-empty-state"
    );
    const resourceGrid = dashboard.querySelector("#devspace-resource-grid");
    const addResource = dashboard.querySelector("#devspace-add-resource");
    resourceEmpty.hidden = hasResources;
    resourceGrid.hidden = !hasResources;
    addResource.hidden = !hasResources;
    dashboard.querySelector("#devspace-resource-summary").textContent =
      hasResources
        ? `${resources.length} resource${resources.length === 1 ? "" : "s"}`
        : "Connect repositories, deployments, or local servers to ground the browser agent.";

    const activeIdentity = this.#store.getIdentity(project.defaultIdentityId);
    dashboard.querySelector("#devspace-tabs-summary").textContent = tabs.length
      ? `${tabs.length} open`
      : "No tabs";
    dashboard.querySelector("#devspace-identities-summary").textContent =
      activeIdentity?.name || "Browser default";
    const snapshots = this.#store.getSnapshots(project.id);
    dashboard.querySelector("#devspace-snapshots-summary").textContent =
      snapshots.length ? `${snapshots.length} saved` : "No snapshots";
    const latestSnapshot = snapshots[0] ?? null;
    const latestElement = dashboard.querySelector("#devspace-latest-snapshot");
    latestElement.hidden = !latestSnapshot;
    if (latestSnapshot) {
      dashboard.querySelector("#devspace-latest-snapshot-meta").textContent =
        `${latestSnapshot.tabs.length} tab${latestSnapshot.tabs.length === 1 ? "" : "s"} · ${formatRelativeTime(latestSnapshot.createdAt)}`;
    }

    const aiSummary = dashboard.querySelector("#devspace-ai-activity-summary");
    const aiDetail = dashboard.querySelector("#devspace-ai-activity-detail");
    const activity = this.#ai?.getProjectActivity(project.id) || null;
    if (activity?.loading) {
      aiSummary.textContent = "Loading AI activity…";
      aiDetail.textContent = "";
    } else if (activity) {
      const receiptCount = activity.receipts.length;
      const flowCount = activity.flowsCount;
      if (receiptCount) {
        const latest = activity.receipts[0];
        aiSummary.textContent = `${receiptCount} recent receipt${receiptCount === 1 ? "" : "s"} · ${flowCount} flow${flowCount === 1 ? "" : "s"}`;
        const goal = String(latest.goal || "")
          .trim()
          .slice(0, 64);
        aiDetail.textContent = `${latest.status || "recorded"}${goal ? ` · ${goal}` : ""} · ${formatRelativeTime(latest.finishedAt || latest.startedAt)}`;
      } else if (flowCount) {
        aiSummary.textContent = `${flowCount} saved Flow${flowCount === 1 ? "" : "s"}`;
        aiDetail.textContent = "No AI receipts in this project yet.";
      } else {
        aiSummary.textContent = "No project AI activity yet.";
        aiDetail.textContent = "Open AI to run a task for this project.";
      }
    } else if (this.#ai?.harnessRunning) {
      aiSummary.textContent = "Loading AI activity…";
      aiDetail.textContent = "";
      this.#ai.requestProjectActivity(project.id);
    } else {
      aiSummary.textContent = "Open AI to run tasks for this project.";
      aiDetail.textContent =
        "Project receipts and saved Flows appear here after the AI panel runs.";
    }

    const filterValue = dashboard
      .querySelector("#devspace-resource-filter")
      .value.trim();
    const filter = filterValue.toLowerCase();
    const filtered = filter
      ? resources.filter(resource => {
          const haystack =
            `${resource.name} ${resource.url} ${resourceCategoryLabel(resource.category)}`.toLowerCase();
          return haystack.includes(filter);
        })
      : resources;
    const grid = dashboard.querySelector("#devspace-resource-grid");
    grid.replaceChildren(
      ...filtered.map(resource =>
        this.#createResourceCard(resource, project, !filter)
      )
    );
    if (hasResources && !filtered.length) {
      grid.append(
        createElement(this.document, "div", {
          className: "devspace-empty-inline",
          text: normalizeOmniboxUrl(filterValue)
            ? "No matching resource. Press Enter to open this URL."
            : "No resources match that filter.",
        })
      );
    }

    const recentSection = dashboard.querySelector("#devspace-recent-section");
    const recentList = dashboard.querySelector("#devspace-recent-list");
    recentSection.hidden = recent.length === 0;
    recentList.replaceChildren(
      ...recent.slice(0, 6).map(resource =>
        createElement(this.document, "button", {
          className: "devspace-recent-item",
          attributes: {
            "data-action": "open-resource",
            "data-project-id": resource.projectId,
            "data-resource-id": resource.id,
            title: resource.url,
          },
          children: [
            iconImage(
              this.document,
              RESOURCE_CATEGORY_ICONS[resource.category] ??
                RESOURCE_CATEGORY_ICONS.other,
              "devspace-recent-icon"
            ),
            createElement(this.document, "span", {
              className: "devspace-recent-text",
              children: [
                createElement(this.document, "strong", {
                  text: resource.name,
                }),
                createElement(this.document, "small", {
                  text: formatRelativeTime(resource.openedAt),
                }),
              ],
            }),
            zenIcon(this.document, "arrow-right", "devspace-recent-chevron"),
          ],
        })
      )
    );
  }

  #createResourceCard(resource, project, canReorder = false) {
    const icon =
      RESOURCE_CATEGORY_ICONS[resource.category] ??
      RESOURCE_CATEGORY_ICONS.other;
    const card = createElement(this.document, "article", {
      className: `devspace-resource-card${canReorder ? " is-reorderable" : ""}`,
      attributes: { "data-resource-id": resource.id },
    });
    if (canReorder) {
      card.draggable = true;
      this.#bindResourceDrag(card, resource, project);
    }
    card.style.setProperty(
      "--devspace-resource-accent",
      projectColorValue(project.color)
    );
    const header = createElement(this.document, "div", {
      className: "devspace-resource-header",
      children: [
        createElement(this.document, "span", {
          className: "devspace-resource-icon-wrap",
          children: [
            resource.icon
              ? createElement(this.document, "span", {
                  className: "devspace-resource-glyph",
                  text: resource.icon,
                })
              : iconImage(this.document, icon, "devspace-resource-icon"),
          ],
        }),
        createElement(this.document, "div", {
          className: "devspace-resource-heading",
          children: [
            createElement(this.document, "h3", { text: resource.name }),
            createElement(this.document, "span", {
              className: "devspace-resource-category",
              text: resourceCategoryLabel(resource.category),
            }),
          ],
        }),
        createElement(this.document, "button", {
          className: `devspace-pin-button${resource.pinned ? " is-pinned" : ""}`,
          attributes: {
            "data-action": "toggle-resource-pin",
            "data-project-id": project.id,
            "data-resource-id": resource.id,
            title: resource.pinned ? "Unpin resource" : "Pin resource",
            "aria-label": resource.pinned ? "Unpin resource" : "Pin resource",
          },
          children: [
            zenIcon(
              this.document,
              resource.pinned ? "unpin" : "pin",
              "devspace-icon devspace-pin-icon"
            ),
          ],
        }),
        createElement(this.document, "button", {
          className: "devspace-icon-button devspace-resource-menu-button",
          attributes: {
            "data-action": "resource-menu",
            "data-project-id": project.id,
            "data-resource-id": resource.id,
            title: "Resource actions",
            "aria-label": "Resource actions",
          },
          children: [zenIcon(this.document, "menu", "devspace-icon")],
        }),
      ],
    });
    const url = createElement(this.document, "div", {
      className: "devspace-resource-url",
      text: this.#displayUrl(resource.url),
      attributes: { title: resource.url },
    });
    const identity = this.#store.getIdentity(
      resource.identityId ?? project.defaultIdentityId
    );
    const identityRow = createElement(this.document, "div", {
      className: "devspace-resource-meta",
      children: [
        createElement(this.document, "span", {
          className: "devspace-identity-chip",
          children: [
            createElement(this.document, "span", {
              className: "devspace-identity-dot",
              style: {
                background: identity
                  ? this.#containerColor(identity.color)
                  : "var(--devspace-muted)",
              },
            }),
            createElement(this.document, "span", {
              text: identity?.name ?? "Browser default",
            }),
          ],
        }),
      ],
    });
    const actions = createElement(this.document, "div", {
      className: "devspace-resource-actions",
      children: [
        createElement(this.document, "button", {
          className: "devspace-button devspace-button-primary",
          attributes: {
            "data-action": "open-resource",
            "data-project-id": project.id,
            "data-resource-id": resource.id,
          },
          children: [
            zenIcon(this.document, "open", "devspace-icon"),
            createElement(this.document, "span", { text: "Open" }),
          ],
        }),
      ],
    });
    card.append(header, url, identityRow, actions);
    return card;
  }

  #bindResourceDrag(card, resource, project) {
    let startedFromButton = false;
    const clearIndicators = () => {
      for (const item of this.#dashboard.querySelectorAll(
        ".devspace-resource-card"
      )) {
        item.classList.remove("is-dragging", "drop-before", "drop-after");
      }
    };
    card.addEventListener("pointerdown", event => {
      startedFromButton = !!event.target.closest?.("button");
    });
    card.addEventListener("dragstart", event => {
      if (startedFromButton) {
        event.preventDefault();
        return;
      }
      event.dataTransfer?.setData(
        "application/x-devspace-resource",
        resource.id
      );
      event.dataTransfer?.setData("text/plain", resource.id);
      if (event.dataTransfer) {
        event.dataTransfer.effectAllowed = "move";
      }
      card.classList.add("is-dragging");
    });
    card.addEventListener("dragend", clearIndicators);
    card.addEventListener("dragover", event => {
      const dragTypes = event.dataTransfer?.types ?? [];
      if (
        !dragTypes.includes("application/x-devspace-resource") &&
        !dragTypes.includes("text/plain")
      ) {
        return;
      }
      event.preventDefault();
      if (event.dataTransfer) {
        event.dataTransfer.dropEffect = "move";
      }
      for (const item of this.#dashboard.querySelectorAll(
        ".devspace-resource-card.drop-before, .devspace-resource-card.drop-after"
      )) {
        if (item !== card) {
          item.classList.remove("drop-before", "drop-after");
        }
      }
      const rect = card.getBoundingClientRect();
      const after = event.clientY > rect.top + rect.height / 2;
      card.classList.toggle("drop-after", after);
      card.classList.toggle("drop-before", !after);
    });
    card.addEventListener("dragleave", event => {
      if (!card.contains(event.relatedTarget)) {
        card.classList.remove("drop-before", "drop-after");
      }
    });
    card.addEventListener("drop", event => {
      event.preventDefault();
      const draggedId =
        event.dataTransfer?.getData("application/x-devspace-resource") ||
        event.dataTransfer?.getData("text/plain");
      const dropAfter = card.classList.contains("drop-after");
      clearIndicators();
      if (!draggedId || draggedId === resource.id) {
        return;
      }
      const cards = [
        ...this.#dashboard.querySelectorAll(
          "#devspace-resource-grid .devspace-resource-card"
        ),
      ];
      const ids = cards
        .map(item => item.dataset.resourceId)
        .filter(id => id !== draggedId);
      const targetIndex = ids.indexOf(resource.id);
      if (targetIndex < 0) {
        return;
      }
      ids.splice(targetIndex + (dropAfter ? 1 : 0), 0, draggedId);
      this.#store.reorderResources(project.id, ids);
      this.#renderDashboard();
    });
  }

  #badge(text, kind = "") {
    return createElement(this.document, "span", {
      className: `devspace-badge${kind ? ` devspace-badge-${kind}` : ""}`,
      text,
    });
  }

  #identityBadge(identityId) {
    const identity = this.#store.getIdentity(identityId);
    if (!identity) {
      return createElement(this.document, "span", {
        className: "devspace-badge devspace-badge-identity",
        children: [
          zenIcon(this.document, "container-tab", "devspace-badge-icon"),
          createElement(this.document, "span", { text: "Default identity" }),
        ],
      });
    }
    const badge = createElement(this.document, "span", {
      className: "devspace-badge devspace-badge-identity",
      children: [
        createElement(this.document, "span", {
          className: "devspace-identity-dot",
          style: { background: this.#containerColor(identity.color) },
        }),
        createElement(this.document, "span", { text: identity.name }),
      ],
    });
    return badge;
  }

  #displayUrl(url) {
    try {
      const parsed = new URL(url);
      const path = `${parsed.pathname === "/" ? "" : parsed.pathname}${parsed.search}`;
      return `${parsed.host}${path}`;
    } catch {
      return url;
    }
  }

  #containerColor(color) {
    try {
      return (
        lazy.ContextualIdentityService.getContainerColorCode(color) ??
        "var(--devspace-muted)"
      );
    } catch {
      return "var(--devspace-muted)";
    }
  }

  #currentWorkspace() {
    try {
      return this.window.gZenWorkspaces.getActiveWorkspace() ?? null;
    } catch {
      return null;
    }
  }

  #workspaceForProject(project) {
    if (!project?.workspaceId) {
      return null;
    }
    return (
      this.window.gZenWorkspaces
        .getWorkspaces()
        .find(workspace => workspace.uuid === project.workspaceId) ?? null
    );
  }

  #currentProject() {
    const workspace = this.#currentWorkspace();
    if (!workspace) {
      return null;
    }
    return this.#store.getProjectByWorkspaceId(workspace.uuid);
  }

  #projectTabs(project) {
    if (!project?.workspaceId) {
      return [];
    }
    return Array.from(this.window.gBrowser.tabs).filter(
      tab =>
        !tab.closing &&
        tab.getAttribute("zen-workspace-id") === project.workspaceId
    );
  }

  #runWorkspaceMutation(operation) {
    const run = this.#workspaceMutationChain.catch(() => {}).then(operation);
    this.#workspaceMutationChain = run.catch(() => {});
    return run;
  }

  #scheduleReconcile(reason = "sync") {
    if (this.#destroyed || this.#private) {
      return;
    }
    if (this.#reconcileTimer) {
      return;
    }
    this.#reconcileTimer = this.window.setTimeout(() => {
      this.#reconcileTimer = null;
      this.#reconcileNow(reason).catch(error =>
        console.error("DEVSPACE: workspace sync failed", error)
      );
    }, 80);
  }

  async #syncBrowserState(reason = "sync") {
    return this.#reconcileNow(reason);
  }

  async #reconcileNow(_reason = "sync") {
    const generation = ++this.#reconcileGeneration;
    const run = this.#reconcileChain
      .catch(() => {})
      .then(async () => {
        await this.#workspaceMutationChain.catch(() => {});
        if (this.#destroyed || this.#private) {
          return null;
        }
        const previous = this.#store.getActiveProject();
        this.#syncIdentities();
        const workspaces = this.window.gZenWorkspaces.getWorkspaces();
        const identitiesByContainer = new Map(
          this.#store
            .getIdentities()
            .map(identity => [identity.containerId, identity])
        );
        const result = this.#store.reconcileWorkspaces(
          workspaces,
          identitiesByContainer
        );
        const workspace = this.#currentWorkspace();
        const workspaceProject = workspace
          ? this.#store.getProjectByWorkspaceId(workspace.uuid)
          : null;
        if (workspaceProject) {
          if (
            previous &&
            previous.id !== workspaceProject.id &&
            previous.archivedAt === null
          ) {
            const livePrevious = this.#store.getProject(previous.id);
            if (livePrevious && !livePrevious.archivedAt) {
              this.saveProjectSnapshot(livePrevious, "switch");
            }
          }
          this.#store.setActiveProject(workspaceProject.id);
        } else {
          this.#store.setActiveProject(null);
        }
        this.#notifyReconcileResult(result);
        if (generation === this.#reconcileGeneration) {
          this.#renderChrome();
          this.#updateDashboard();
        }
        return result;
      });
    this.#reconcileChain = run.catch(error => {
      console.error("DEVSPACE: workspace sync failed", error);
    });
    return run;
  }

  #notifyReconcileResult(result) {
    if (!result) {
      return;
    }
    for (const entry of result.archived || []) {
      if (this.#archivedNoticeIds.has(entry.id)) {
        continue;
      }
      this.#archivedNoticeIds.add(entry.id);
      this.#toast(
        `Workspace deleted in Zen. Archived project "${entry.name}" so its resources, snapshots, and AI project data are preserved. Recover it from Archived projects.`,
        "warning"
      );
    }
    for (const entry of result.purged || []) {
      this.#toast(
        `Workspace deleted in Zen. Removed the empty project "${entry.name}".`
      );
    }
  }

  #syncIdentities() {
    if (!Services.prefs.getBoolPref("privacy.userContext.enabled", false)) {
      this.#store.syncIdentities([]);
      return [];
    }
    let identities = [];
    try {
      identities = lazy.ContextualIdentityService.getPublicIdentities().map(
        identity => ({
          containerId: identity.userContextId,
          name:
            identity.name ||
            lazy.ContextualIdentityService.getUserContextLabel(
              identity.userContextId
            ),
          icon: identity.icon || "circle",
          color: identity.color || "gray",
        })
      );
    } catch (error) {
      console.error("DEVSPACE: could not read contextual identities", error);
    }
    this.#store.syncIdentities(identities);
    return identities;
  }

  #queueTabManagerRefresh() {
    if (!this.#tabManagerState) {
      this.#updateDashboard();
      return;
    }
    this.window.clearTimeout(this.#snapshotRefreshTimer);
    this.#snapshotRefreshTimer = this.window.setTimeout(() => {
      this.#renderTabManagerList();
      this.#updateDashboard();
    }, 80);
  }

  #isDashboardSurface(tab) {
    if (!tab || tab.closing || tab.hasAttribute("devspace-opened-tab")) {
      return false;
    }
    if (tab.hasAttribute("devspace-home-tab")) {
      const uri = tabURI(tab);
      if (uri === "about:newtab" || uri === "about:home") {
        return true;
      }
      return (
        uri === "about:blank" &&
        !tab.linkedBrowser?.webProgress?.isLoadingDocument
      );
    }
    if (!this.#store.getSettings().showHomeOnNewTab) {
      return false;
    }
    if (tab.hasAttribute("zen-empty-tab")) {
      return true;
    }
    const uri = tabURI(tab);
    if (uri === "about:newtab" || uri === "about:home") {
      return true;
    }
    if (uri !== "about:blank") {
      return false;
    }
    return !tab.linkedBrowser?.webProgress?.isLoadingDocument;
  }

  #updateDashboard() {
    const dashboard = this.#dashboard;
    if (!dashboard) {
      return;
    }
    const tab = this.window.gBrowser.selectedTab;
    const show = !this.#private && this.#isDashboardSurface(tab);
    dashboard.hidden = !show;
    if (show) {
      this.#syncCompactSidebar();
      this.#queueDashboardBounds();
      this.#renderDashboard();
    }
    this.#ai?.setContext(this.getAIContext());
  }

  #focusDashboardSearch() {
    if (!this.#dashboard || this.#dashboard.hidden) {
      this.openDashboard();
    }
    this.window.requestAnimationFrame(() => {
      const input = this.#dashboard?.querySelector("#devspace-resource-filter");
      input?.focus();
      input?.select();
    });
  }

  #openOmniboxValue() {
    const project = this.#currentProject();
    const input = this.#dashboard?.querySelector("#devspace-resource-filter");
    const value = input?.value.trim();
    if (!project || !value) {
      return;
    }
    const resources = this.#store
      .getState()
      .resources.filter(resource => resource.projectId === project.id);
    const needle = value.toLowerCase();
    const exact =
      resources.find(resource => resource.url.toLowerCase() === needle) ||
      resources.find(resource => resource.name.toLowerCase() === needle);
    const partial =
      exact ||
      resources.find(resource =>
        `${resource.name} ${resource.url}`.toLowerCase().includes(needle)
      );
    if (partial) {
      input.value = "";
      this.#renderDashboard();
      this.openResource(project.id, partial.id);
      return;
    }
    const url = normalizeOmniboxUrl(value);
    if (!url) {
      this.#toast("Enter a resource name or a valid URL.", "error");
      return;
    }
    const identity = this.#store.getIdentity(project.defaultIdentityId);
    let userContextId = identity?.containerId ?? 0;
    if (userContextId && !this.#containerExists(userContextId)) {
      userContextId = 0;
    }
    this.#openTab(url, {
      userContextId,
      pinned: false,
      inBackground: false,
    });
    input.value = "";
    this.#renderDashboard();
  }

  openCommandCenter() {
    this.#focusDashboardSearch();
  }

  getAIContext() {
    const tab = this.window.gBrowser.selectedTab;
    const project = this.#currentProject();
    const containerId = tabContainerId(tab);
    const identity = this.#store
      .getIdentities()
      .find(item => item.containerId === containerId);
    let tabHost = "";
    try {
      tabHost = new URL(tabURI(tab)).host;
    } catch {
      tabHost = "";
    }
    return {
      projectId: project?.id ?? null,
      projectName: project?.name ?? null,
      projectColor: project ? projectColorValue(project.color) : null,
      tabId: tab?.linkedBrowser?.browsingContext?.id ?? null,
      tabTitle: tabLabel(tab),
      tabUrl: tabURI(tab),
      tabHost,
      containerId,
      identityName: identity?.name || "Browser default",
    };
  }

  onAIStateChange(isOpen) {
    const button = this.#dashboard?.querySelector("#devspace-ai-toggle");
    if (button) {
      button.classList.toggle("is-active", isOpen);
      button.setAttribute("aria-pressed", isOpen ? "true" : "false");
      button.setAttribute(
        "title",
        isOpen
          ? "Close DEVSPACE AI (Ctrl+Shift+A)"
          : "DEVSPACE AI (Ctrl+Shift+A)"
      );
    }
    if (this.#aiSidebarButton) {
      this.#aiSidebarButton.classList.toggle("is-active", isOpen);
      this.#aiSidebarButton.setAttribute(
        "aria-pressed",
        isOpen ? "true" : "false"
      );
    }
  }

  onAIActivityChanged() {
    if (this.#initialized && this.#dashboard && !this.#dashboard.hidden) {
      this.#renderDashboard();
    }
  }

  toggleAI() {
    this.#ai?.toggle();
  }

  openAI() {
    this.#ai?.open();
  }

  openNewProject() {
    this.#showProjectDialog();
  }

  openSnapshots(projectId = null) {
    this.openSnapshotManager(projectId);
  }

  saveCurrentSnapshot() {
    this.saveProjectSnapshot(this.#currentProject(), "manual");
  }

  async #pickDevSpaceFile(mode, title, defaultName = "") {
    const picker = Cc["@mozilla.org/filepicker;1"].createInstance(
      Ci.nsIFilePicker
    );
    picker.init(this.window.browsingContext, title, mode);
    picker.appendFilter("DEVSPACE data", "*.json");
    if (defaultName) {
      picker.defaultString = defaultName;
    }
    const result = await new Promise(resolve => picker.open(resolve));
    return { result, file: picker.file };
  }

  async #exportDevSpaceData() {
    try {
      const date = new Date().toISOString().slice(0, 10);
      const { result, file } = await this.#pickDevSpaceFile(
        Ci.nsIFilePicker.modeSave,
        "Export DEVSPACE data",
        `devspace-${date}.json`
      );
      if (
        result !== Ci.nsIFilePicker.returnOK &&
        result !== Ci.nsIFilePicker.returnReplace
      ) {
        return;
      }
      const data = this.#store.exportState();
      await IOUtils.writeUTF8(file.path, JSON.stringify(data, null, 2));
      this.#toast(
        `Exported ${data.state.projects.length} project${data.state.projects.length === 1 ? "" : "s"}`
      );
    } catch (error) {
      console.error("DEVSPACE: export failed", error);
      this.#toast("DEVSPACE could not export this profile.", "error");
    }
  }

  #remapImportedWorkspaces(state) {
    const workspaces = this.window.gZenWorkspaces.getWorkspaces();
    const workspaceById = new Map(
      workspaces.map(workspace => [workspace.uuid, workspace])
    );
    const workspaceByName = new Map(
      workspaces.map(workspace => [
        String(workspace.name ?? "")
          .trim()
          .toLowerCase(),
        workspace,
      ])
    );
    const usedWorkspaces = new Set();
    for (const project of state.projects) {
      let workspaceId = project.workspaceId;
      if (workspaceId && !workspaceById.has(workspaceId)) {
        workspaceId =
          workspaceByName.get(project.name.trim().toLowerCase())?.uuid ?? null;
      }
      if (workspaceId && usedWorkspaces.has(workspaceId)) {
        workspaceId = null;
      }
      if (workspaceId) {
        usedWorkspaces.add(workspaceId);
      }
      project.workspaceId = workspaceId;
    }
  }

  #remapImportedIdentities(state) {
    const containersEnabled = Services.prefs.getBoolPref(
      "privacy.userContext.enabled",
      false
    );
    let nativeContainers = [];
    if (containersEnabled) {
      try {
        nativeContainers = lazy.ContextualIdentityService.getPublicIdentities();
      } catch (error) {
        console.error("DEVSPACE: could not read native containers", error);
      }
    }
    const containerByName = new Map(
      nativeContainers.map(container => [
        String(container.name).trim().toLowerCase(),
        container.userContextId,
      ])
    );
    const containerRemap = new Map();
    const keptIdentities = [];
    const removedIdentityIds = new Set();
    for (const identity of state.identities) {
      let containerId = containerByName.get(identity.name.trim().toLowerCase());
      if (!containerId && containersEnabled) {
        try {
          const created = lazy.ContextualIdentityService.create(
            identity.name,
            identity.icon,
            identity.color
          );
          containerId = created?.userContextId ?? null;
          if (containerId) {
            containerByName.set(
              identity.name.trim().toLowerCase(),
              containerId
            );
          }
        } catch (error) {
          console.error(
            "DEVSPACE: could not create an imported container",
            error
          );
        }
      }
      if (!containerId) {
        removedIdentityIds.add(identity.id);
        continue;
      }
      containerRemap.set(identity.containerId, containerId);
      identity.containerId = containerId;
      keptIdentities.push(identity);
    }
    state.identities = keptIdentities;
    for (const project of state.projects) {
      if (removedIdentityIds.has(project.defaultIdentityId)) {
        project.defaultIdentityId = null;
      }
    }
    for (const resource of state.resources) {
      if (removedIdentityIds.has(resource.identityId)) {
        resource.identityId = null;
      }
    }
    for (const snapshot of state.snapshots) {
      for (const tab of snapshot.tabs) {
        tab.userContextId = containerRemap.get(tab.userContextId) ?? 0;
      }
    }
    for (const parked of state.parkedTabs) {
      parked.userContextId = containerRemap.get(parked.userContextId) ?? 0;
    }
  }

  #prepareImportedState(raw) {
    const payload = raw?.state ?? raw?.data ?? raw;
    const result = normalizeState(payload);
    if (result.futureVersion) {
      throw new Error(
        "This file was written by a newer DEVSPACE schema. Update DEVSPACE before importing it."
      );
    }
    if (!result.state.projects.length && payload?.projects?.length) {
      throw new Error("No valid projects were found in this file.");
    }
    const state = result.state;
    this.#remapImportedWorkspaces(state);
    this.#remapImportedIdentities(state);
    return {
      state,
      dropped: result.dropped,
      migratedFrom: result.migratedFrom,
    };
  }

  async #importDevSpaceData() {
    if (this.#store.readOnly) {
      this.#toast(
        "Metadata is read-only in this newer-schema profile.",
        "error"
      );
      return;
    }
    try {
      const { result, file } = await this.#pickDevSpaceFile(
        Ci.nsIFilePicker.modeOpen,
        "Import DEVSPACE data"
      );
      if (result !== Ci.nsIFilePicker.returnOK) {
        return;
      }
      let raw;
      try {
        const text = (await IOUtils.readUTF8(file.path)).replace(/^\uFEFF/, "");
        raw = JSON.parse(text);
      } catch (error) {
        console.error("DEVSPACE: import file was not valid JSON", error);
        this.#toast("That file is not valid DEVSPACE JSON.", "error");
        return;
      }
      const previewPayload = raw?.state ?? raw?.data ?? raw;
      const preview = normalizeState(previewPayload);
      if (preview.futureVersion) {
        throw new Error(
          "This file was written by a newer DEVSPACE schema. Update DEVSPACE before importing it."
        );
      }
      if (
        !preview.state.projects.length &&
        Array.isArray(previewPayload?.projects) &&
        previewPayload.projects.length
      ) {
        throw new Error("No valid projects were found in this file.");
      }
      const confirmed = await this.#confirm({
        title: "Replace DEVSPACE data?",
        body:
          `This imports ${preview.state.projects.length} project(s), ` +
          `${preview.state.resources.length} resource(s), and ` +
          `${preview.state.identities.length} identity record(s). ` +
          "Your current DEVSPACE metadata will be backed up first. " +
          "Missing container identities will be created in this browser. " +
          "Browser tabs, history, cookies, and containers are not deleted.",
        confirmLabel: "Import data",
        danger: true,
      });
      if (!confirmed) {
        return;
      }
      const prepared = this.#prepareImportedState(raw);
      const counts = await this.#store.importState(prepared.state);
      await this.#syncBrowserState();
      this.#renderChrome();
      this.#closeModal();
      this.#toast(
        `Imported ${counts.projects} project${counts.projects === 1 ? "" : "s"}`
      );
    } catch (error) {
      console.error("DEVSPACE: import failed", error);
      this.#toast(
        error.message || "DEVSPACE could not import this file.",
        "error"
      );
    }
  }

  async #resetDevSpaceData() {
    if (this.#store.readOnly) {
      this.#toast(
        "Metadata is read-only in this newer-schema profile.",
        "error"
      );
      return;
    }
    const confirmed = await this.#confirm({
      title: "Reset DEVSPACE data?",
      body:
        "This deletes DEVSPACE projects, saved resources, identity links, " +
        "snapshots, parked tabs, recent history, and preferences. " +
        "Browser tabs, history, cookies, bookmarks, and Firefox containers " +
        "are not deleted. The current metadata will be backed up first.",
      confirmLabel: "Reset DEVSPACE data",
      danger: true,
    });
    if (!confirmed) {
      return;
    }
    try {
      await this.#store.resetState();
      await this.#syncBrowserState();
      this.#renderChrome();
      this.#closeModal();
      this.#toast("DEVSPACE data reset");
    } catch (error) {
      console.error("DEVSPACE: reset failed", error);
      this.#toast("DEVSPACE could not reset its data.", "error");
    }
  }

  async #restoreDevSpaceBackup() {
    if (this.#store.readOnly) {
      this.#toast(
        "Metadata is read-only in this newer-schema profile.",
        "error"
      );
      return;
    }
    const confirmed = await this.#confirm({
      title: "Restore the last known-good DEVSPACE backup?",
      body:
        "This replaces the current DEVSPACE metadata with state.backup.json. " +
        "The current metadata file will be preserved as a timestamped backup.",
      confirmLabel: "Restore backup",
      danger: true,
    });
    if (!confirmed) {
      return;
    }
    try {
      const counts = await this.#store.recoverFromBackup();
      await this.#syncBrowserState();
      this.#renderChrome();
      this.#closeModal();
      this.#toast(
        `Restored backup with ${counts.projects} project${counts.projects === 1 ? "" : "s"}`
      );
    } catch (error) {
      console.error("DEVSPACE: backup restore failed", error);
      this.#toast(
        error.message || "No usable DEVSPACE backup was found.",
        "error"
      );
    }
  }

  async #openCompatibilityReport() {
    const load = this.#store.getLoadReport();
    const recovery = this.#store.getRecoveryInfo();
    const containersEnabled = Services.prefs.getBoolPref(
      "privacy.userContext.enabled",
      false
    );
    let containers = 0;
    try {
      containers = containersEnabled
        ? lazy.ContextualIdentityService.getPublicIdentities().length
        : 0;
    } catch {
      containers = 0;
    }
    const normalWindows = Array.from(
      Services.wm.getEnumerator("navigator:browser")
    ).filter(
      browserWindow =>
        !browserWindow.closed &&
        !lazy.PrivateBrowsingUtils.isWindowPrivate(browserWindow)
    ).length;
    let extensions = 0;
    try {
      const addons = await lazy.AddonManager.getAddonsByTypes(["extension"]);
      extensions = addons.filter(addon => addon.isActive).length;
    } catch {
      extensions = 0;
    }
    const unloadAvailable =
      typeof this.window.gBrowser.explicitUnloadTabs === "function" ||
      typeof this.window.gBrowser.discardBrowser === "function";
    const rows = [
      [
        "Metadata schema",
        `v${this.#store.getSchemaVersion()}${
          load.migratedFrom !== null
            ? ` · migrated from v${load.migratedFrom}`
            : ""
        }`,
        "ok",
      ],
      [
        "Last metadata load",
        `${load.source}${load.recovered ? " · recovered from corruption" : ""}`,
        load.recovered ? "warn" : "ok",
      ],
      [
        "Metadata mode",
        recovery.readOnly
          ? `read-only · newer schema v${load.originalSchemaVersion}`
          : "read/write",
        recovery.readOnly ? "warn" : "ok",
      ],
      [
        "Crash count",
        String(recovery.crashCount),
        recovery.crashCount ? "warn" : "ok",
      ],
      [
        "Recovery pending",
        recovery.needsRecovery
          ? "yes — check Snapshots or reset recovery"
          : "no",
        recovery.needsRecovery ? "warn" : "ok",
      ],
      [
        "Containers",
        containersEnabled
          ? `enabled · ${containers} container${containers === 1 ? "" : "s"}`
          : "disabled",
        containersEnabled ? "ok" : "warn",
      ],
      [
        "Two-container isolation",
        containers >= 2 ? "ready" : "needs two containers",
        containers >= 2 ? "ok" : "warn",
      ],
      [
        "OAuth / SSO",
        "native Firefox opener + container context; resources open with userContextId",
        "native",
      ],
      [
        "Downloads",
        "native Firefox download manager; DEVSPACE does not intercept",
        "native",
      ],
      [
        "Popups / permissions",
        "native Firefox permission prompts and popup blocking",
        "native",
      ],
      [
        "Extensions",
        `${extensions} active extension${extensions === 1 ? "" : "s"} · shared across projects`,
        "native",
      ],
      [
        "Private windows",
        "DEVSPACE dashboard and metadata writes are disabled",
        "native",
      ],
      ["Open normal windows", String(normalWindows), "ok"],
      [
        "Native tab unload",
        unloadAvailable ? "available" : "unavailable",
        unloadAvailable ? "ok" : "warn",
      ],
    ];
    const body = createElement(this.document, "div", {
      className: "devspace-diagnostic-list",
    });
    for (const [label, value, tone] of rows) {
      body.append(
        createElement(this.document, "div", {
          className: `devspace-diagnostic-row is-${tone}`,
          children: [
            createElement(this.document, "strong", { text: label }),
            createElement(this.document, "span", { text: value }),
          ],
        })
      );
    }
    this.#showModal({
      title: "Compatibility & recovery",
      subtitle: "Browser-native behavior and local metadata status.",
      body,
      actions: [{ label: "Close", variant: "ghost" }],
    });
  }

  openSettings() {
    const settings = this.#store.getSettings();
    const form = createElement(this.document, "div", {
      className: "devspace-form",
    });
    const makeToggle = (key, label, description) => {
      const input = createElement(this.document, "input", {
        attributes: { type: "checkbox" },
      });
      input.checked = !!settings[key];
      const row = createElement(this.document, "label", {
        className: "devspace-check-row",
        children: [
          input,
          createElement(this.document, "span", {
            children: [
              createElement(this.document, "strong", { text: label }),
              createElement(this.document, "small", {
                text: description,
                style: { display: "block", color: "var(--devspace-muted)" },
              }),
            ],
          }),
        ],
      });
      form.append(row);
      return input;
    };
    const restoreLast = makeToggle(
      "restoreLastProject",
      "Reopen the last active project",
      "Switch to the last DEVSPACE project when a new window starts."
    );
    const autoSnapshot = makeToggle(
      "autoSnapshot",
      "Create periodic session snapshots",
      "Saves a lightweight URL, order, pinned, and identity snapshot every two minutes while the window is active."
    );
    const confirmUnload = makeToggle(
      "confirmUnload",
      "Confirm before unloading a tab",
      "Shows a warning before Gecko releases a tab's active page."
    );
    const autoRecovery = makeToggle(
      "autoRecovery",
      "Recover after an unclean shutdown",
      "Saves a recovery snapshot of the current project tabs when DEVSPACE detects a crashed or force-closed session."
    );
    const showHomeOnNewTab = makeToggle(
      "showHomeOnNewTab",
      "Show DEVSPACE Home on new and blank tabs",
      "When off, new tabs stay native; DEVSPACE Home still opens from the sidebar button and command palette."
    );
    const load = this.#store.getLoadReport();
    const recovery = this.#store.getRecoveryInfo();
    const dataSection = createElement(this.document, "section", {
      className: "devspace-settings-section",
      children: [
        createElement(this.document, "h3", {
          className: "devspace-settings-heading",
          text: "Data & recovery",
        }),
        createElement(this.document, "p", {
          className: "devspace-form-note",
          text:
            `Schema v${this.#store.getSchemaVersion()} · last load: ${load.source}` +
            (load.migratedFrom !== null
              ? ` · migrated from v${load.migratedFrom}`
              : "") +
            ` · crashes: ${recovery.crashCount}` +
            (recovery.needsRecovery ? " · recovery pending" : "") +
            (recovery.readOnly ? " · read-only" : ""),
        }),
      ],
    });
    const dataActions = createElement(this.document, "div", {
      className: "devspace-data-actions",
    });
    const addDataButton = (label, handler) => {
      const button = createElement(this.document, "button", {
        className: "devspace-button devspace-button-small",
        attributes: { type: "button" },
        text: label,
      });
      button.addEventListener("click", handler);
      dataActions.append(button);
    };
    addDataButton("Export data", () => this.#exportDevSpaceData());
    addDataButton("Import data", () => this.#importDevSpaceData());
    addDataButton("Restore backup", () => this.#restoreDevSpaceBackup());
    addDataButton("Reset data", () => this.#resetDevSpaceData());
    addDataButton("Compatibility", () => this.#openCompatibilityReport());
    if (recovery.needsRecovery) {
      addDataButton("Dismiss recovery", () => {
        this.#store.dismissRecovery();
        this.openSettings();
      });
    }
    dataSection.append(dataActions);
    form.append(dataSection);
    this.#showModal({
      title: "DEVSPACE preferences",
      subtitle: "Local to this profile.",
      body: form,
      actions: [
        { label: "Cancel", variant: "ghost" },
        {
          label: "Save preferences",
          variant: "primary",
          submit: true,
          onClick: () => {
            this.#store.updateSettings({
              restoreLastProject: restoreLast.checked,
              autoSnapshot: autoSnapshot.checked,
              confirmUnload: confirmUnload.checked,
              autoRecovery: autoRecovery.checked,
              showHomeOnNewTab: showHomeOnNewTab.checked,
            });
            this.#toast("Preferences saved");
            this.#renderChrome();
            this.#updateDashboard();
            return true;
          },
        },
      ],
    });
  }

  openDashboard() {
    if (this.#dashboard && !this.#dashboard.hidden) {
      return;
    }
    const existingHome = Array.from(this.window.gBrowser.tabs).find(tab => {
      if (!tab.hasAttribute("devspace-home-tab")) {
        return false;
      }
      const uri = tabURI(tab);
      return (
        uri === "about:newtab" ||
        uri === "about:home" ||
        (uri === "about:blank" &&
          !tab.linkedBrowser?.webProgress?.isLoadingDocument)
      );
    });
    const blankTab =
      existingHome ||
      (this.#store.getSettings().showHomeOnNewTab
        ? Array.from(this.window.gBrowser.tabs).find(tab =>
            this.#isDashboardSurface(tab)
          )
        : null);
    if (blankTab) {
      blankTab.setAttribute("devspace-home-tab", "true");
      this.window.gBrowser.selectedTab = blankTab;
      this.#updateDashboard();
      return;
    }
    const principal = Services.scriptSecurityManager.getSystemPrincipal();
    const tab = this.window.gBrowser.addTab("about:newtab", {
      triggeringPrincipal: principal,
      inBackground: false,
      skipAnimation: true,
      allowThirdPartyFixup: false,
    });
    tab.setAttribute("devspace-home-tab", "true");
    this.window.gBrowser.selectedTab = tab;
    this.window.setTimeout(() => {
      this.#updateDashboard();
    }, 80);
  }

  #showProjectActions(project) {
    if (!project) {
      return;
    }
    const body = createElement(this.document, "div", {
      className: "devspace-action-list",
    });
    const archivedCount = this.#store.getArchivedProjects().length;
    const actions = [
      ["Edit project", () => this.#showProjectDialog(project)],
      [
        "Save a snapshot now",
        () => {
          this.#closeModal();
          this.saveProjectSnapshot(project, "manual");
        },
      ],
      [
        "Open tab manager",
        () => {
          this.#closeModal();
          this.openTabManager(project.id);
        },
      ],
      [
        "Open snapshots",
        () => {
          this.#closeModal();
          this.openSnapshotManager(project.id);
        },
      ],
      [
        archivedCount
          ? `Archived projects (${archivedCount})`
          : "Archived projects",
        () => this.openRecoveryManager(),
      ],
      ["DEVSPACE preferences", () => this.openSettings()],
    ];
    for (const [label, callback] of actions) {
      const row = createElement(this.document, "button", {
        className: "devspace-action-row",
        attributes: { type: "button" },
        children: [
          createElement(this.document, "span", { text: label }),
          zenIcon(this.document, "chevron", "devspace-icon"),
        ],
      });
      row.addEventListener("click", callback);
      body.append(row);
    }
    const workspace = this.#workspaceForProject(project);
    this.#showModal({
      title: project.name,
      subtitle: "Project actions",
      body,
      actions: [
        {
          label: "Clear project data",
          variant: "danger",
          onClick: async () => {
            this.#closeModal();
            return this.#confirmClearProjectData(project);
          },
        },
        ...(workspace
          ? [
              {
                label: "Delete workspace",
                variant: "danger",
                onClick: async () => {
                  this.#closeModal();
                  return this.#confirmDeleteProject(project);
                },
              },
            ]
          : []),
        { label: "Close", variant: "ghost" },
      ],
    });
  }

  async #confirmClearProjectData(project) {
    const confirmed = await this.#confirm({
      title: `Clear data for "${project.name}"?`,
      body: "This removes the project's DEVSPACE resources, snapshots, parked tabs, and description. The Zen workspace and its open tabs are kept. Browser history, bookmarks, cookies, and identities are untouched.",
      confirmLabel: "Clear project data",
      danger: true,
    });
    if (!confirmed) {
      return false;
    }
    this.#store.clearProjectData(project.id);
    await this.#reconcileNow("project-data-cleared");
    this.#toast("Project data cleared; workspace kept");
    return true;
  }

  async #confirmDeleteProject(project) {
    const workspace = this.#workspaceForProject(project);
    const confirmed = await this.#confirm({
      title: `Delete workspace and "${project.name}"?`,
      body:
        `This removes the DEVSPACE project, its saved resources, parked tabs, and snapshots. ` +
        (workspace
          ? "It also removes the linked Zen workspace and closes its tabs. "
          : "No linked workspace is present. ") +
        "Browser history, bookmarks, downloads, identities, and cookies are not cleared.",
      confirmLabel: "Delete workspace",
      danger: true,
    });
    if (!confirmed) {
      return false;
    }
    const projectId = project.id;
    if (workspace) {
      try {
        await this.#runWorkspaceMutation(async () => {
          await this.window.gZenWorkspaces.removeWorkspace(workspace.uuid);
        });
      } catch (error) {
        this.#toast(
          error?.message || "The workspace could not be deleted.",
          "error"
        );
        return false;
      }
    }
    this.#store.deleteProject(projectId);
    this.#archivedNoticeIds.delete(projectId);
    await this.#reconcileNow("project-deleted");
    this.#toast("Workspace and project deleted");
    return true;
  }

  openRecoveryManager() {
    const archived = this.#store.getArchivedProjects();
    const body = createElement(this.document, "div", {
      className: "devspace-action-list",
    });
    if (!archived.length) {
      body.append(
        createElement(this.document, "div", {
          className: "devspace-empty-inline",
          text: "No archived projects. Projects are archived when their Zen workspace is deleted and the project still has user data.",
        })
      );
    }
    for (const project of archived) {
      const resourceCount = this.#store.getResources(project.id).length;
      const snapshotCount = this.#store.getSnapshots(project.id).length;
      const row = createElement(this.document, "div", {
        className: "devspace-recovery-row",
        children: [
          createElement(this.document, "div", {
            className: "devspace-recovery-copy",
            children: [
              createElement(this.document, "strong", { text: project.name }),
              createElement(this.document, "small", {
                text: `${resourceCount} resource${resourceCount === 1 ? "" : "s"} · ${snapshotCount} snapshot${snapshotCount === 1 ? "" : "s"} · archived ${formatRelativeTime(project.archivedAt)}`,
              }),
            ],
          }),
          createElement(this.document, "div", {
            className: "devspace-recovery-actions",
          }),
        ],
      });
      const actions = row.querySelector(".devspace-recovery-actions");
      const restoreButton = createElement(this.document, "button", {
        className:
          "devspace-button devspace-button-small devspace-button-primary",
        attributes: { type: "button" },
        text: "Restore",
      });
      restoreButton.addEventListener("click", async () => {
        restoreButton.disabled = true;
        const restored = await this.restoreArchivedProject(project.id);
        if (restored) {
          this.#closeModal();
        } else {
          restoreButton.disabled = false;
        }
      });
      const relinkButton = createElement(this.document, "button", {
        className: "devspace-button devspace-button-small",
        attributes: { type: "button" },
        text: "Relink…",
      });
      relinkButton.addEventListener("click", () =>
        this.#showRelinkProject(project, true)
      );
      const deleteButton = createElement(this.document, "button", {
        className:
          "devspace-button devspace-button-small devspace-button-danger",
        attributes: { type: "button" },
        text: "Delete",
      });
      deleteButton.addEventListener("click", async () => {
        const confirmed = await this.#confirm({
          title: `Delete archived "${project.name}"?`,
          body: "This permanently deletes the archived DEVSPACE project and its resources and snapshots. Browser history and cookies are untouched.",
          confirmLabel: "Delete permanently",
          danger: true,
        });
        if (!confirmed) {
          return;
        }
        this.#store.deleteProject(project.id);
        await this.#reconcileNow("archived-project-deleted");
        this.openRecoveryManager();
      });
      actions.append(restoreButton, relinkButton, deleteButton);
      body.append(row);
    }
    this.#showModal({
      title: "Archived projects",
      subtitle: "Recover projects whose Zen workspace was deleted.",
      body,
      wide: true,
      actions: [{ label: "Close", variant: "ghost" }],
    });
  }

  async restoreArchivedProject(projectId) {
    const project = this.#store.getProject(projectId);
    if (!project?.archivedAt) {
      return false;
    }
    const manager = this.window.gZenWorkspaces;
    if (!manager?.workspaceEnabled) {
      this.#toast("Workspaces are not available in this window.", "error");
      return false;
    }
    const identity = this.#store.getIdentity(project.defaultIdentityId);
    const containerId = identity?.containerId ?? 0;
    let workspace = null;
    try {
      await this.#runWorkspaceMutation(async () => {
        workspace = await manager.createAndSaveWorkspace(
          project.name || "Project",
          normalizeProjectIcon(project.icon),
          false,
          containerId
        );
        if (!workspace?.uuid) {
          throw new Error("The restored workspace could not be created.");
        }
        workspace.name = project.name || "Project";
        workspace.icon = normalizeProjectIcon(project.icon);
        workspace.containerTabId = containerId;
        await manager.saveWorkspace(workspace);
        if (
          !manager.getWorkspaces().some(item => item.uuid === workspace.uuid)
        ) {
          throw new Error("The restored workspace could not be verified.");
        }
        const restored = this.#store.restoreProject(projectId, {
          workspaceId: workspace.uuid,
          defaultIdentityId: identity?.id ?? null,
        });
        if (!restored) {
          throw new Error("The archived project could not be restored.");
        }
      });
      this.#archivedNoticeIds.delete(projectId);
      await manager.changeWorkspaceWithID(workspace.uuid);
      await this.#reconcileNow("project-restored");
      this.#toast("Restored " + project.name + " in a new workspace");
      return true;
    } catch (error) {
      if (workspace?.uuid) {
        try {
          await this.#runWorkspaceMutation(() =>
            manager.removeWorkspace(workspace.uuid)
          );
        } catch (rollbackError) {
          console.error("DEVSPACE: restore rollback failed", rollbackError);
        }
      }
      await this.#reconcileNow("project-restore-failed").catch(() => {});
      this.#toast(
        error?.message || "The archived project could not be restored.",
        "error"
      );
      return false;
    }
  }

  async #linkArchivedProject(project, workspace) {
    const claimed = new Set(
      this.#store
        .getActiveProjects()
        .filter(item => item.workspaceId)
        .map(item => item.workspaceId)
    );
    if (claimed.has(workspace.uuid)) {
      this.#toast("That workspace is already linked to a project.", "error");
      return false;
    }
    const identity = this.#store.getIdentityByContainerId(
      Number(workspace.containerTabId) || 0
    );
    try {
      workspace.name = project.name;
      workspace.icon = normalizeProjectIcon(project.icon);
      await this.window.gZenWorkspaces.saveWorkspace(workspace);
      this.#store.restoreProject(project.id, {
        workspaceId: workspace.uuid,
        defaultIdentityId: identity?.id ?? null,
      });
    } catch (error) {
      this.#toast(error?.message || "Could not relink workspace.", "error");
      return false;
    }
    this.#archivedNoticeIds.delete(project.id);
    await this.window.gZenWorkspaces.changeWorkspaceWithID(workspace.uuid);
    await this.#reconcileNow("project-relinked");
    this.#toast(
      `Linked project "${project.name}" to ${workspace.name || "the workspace"}`
    );
    return true;
  }

  #showResourceActions(project, resourceId) {
    const resource = this.#store.getResource(project.id, resourceId);
    if (!resource) {
      return;
    }
    const body = createElement(this.document, "div", {
      className: "devspace-action-list",
    });
    const actions = [
      [
        "Open with another identity",
        () => this.#showIdentityPicker(project.id, resource.id),
      ],
      [
        "Move resource up",
        () => {
          this.#moveResource(project.id, resource.id, -1);
          this.#closeModal();
        },
      ],
      [
        "Move resource down",
        () => {
          this.#moveResource(project.id, resource.id, 1);
          this.#closeModal();
        },
      ],
      ["Edit resource", () => this.#showResourceDialog(project, resource.id)],
    ];
    for (const [label, callback] of actions) {
      body.append(
        createElement(this.document, "button", {
          className: "devspace-action-row",
          attributes: { type: "button" },
          children: [
            createElement(this.document, "span", { text: label }),
            zenIcon(this.document, "chevron", "devspace-icon"),
          ],
        })
      );
      body.lastElementChild.addEventListener("click", callback);
    }
    this.#showModal({
      title: resource.name,
      subtitle: "Resource actions",
      body,
      actions: [
        {
          label: "Remove resource",
          variant: "danger",
          onClick: async () => this.#deleteResource(project, resource.id),
        },
        { label: "Close", variant: "ghost" },
      ],
    });
  }

  #showRelinkProject(project, archived = false) {
    const claimed = new Set(
      this.#store
        .getActiveProjects()
        .filter(item => item.id !== project.id && item.workspaceId)
        .map(item => item.workspaceId)
    );
    const workspaces = this.window.gZenWorkspaces
      .getWorkspaces()
      .filter(workspace => !claimed.has(workspace.uuid));
    const list = createElement(this.document, "div", {
      className: "devspace-action-list",
    });
    if (!workspaces.length) {
      list.append(
        createElement(this.document, "p", {
          className: "devspace-form-note",
          text: "No unclaimed workspaces are available. Restore the project to create a new workspace for it.",
        })
      );
    }
    for (const workspace of workspaces) {
      const button = createElement(this.document, "button", {
        className: "devspace-action-row",
        attributes: { type: "button" },
        children: [
          createElement(this.document, "span", {
            className: "devspace-panel-project-icon",
            text: projectDisplayGlyph({
              name: workspace.name,
              icon: workspace.icon,
            }),
          }),
          createElement(this.document, "span", {
            text: workspace.name || "Untitled workspace",
          }),
        ],
      });
      button.addEventListener("click", async () => {
        if (archived) {
          button.disabled = true;
          const linked = await this.#linkArchivedProject(project, workspace);
          if (linked) {
            this.#closeModal();
          } else {
            button.disabled = false;
          }
          return;
        }
        try {
          this.#store.updateProject(project.id, {
            workspaceId: workspace.uuid,
          });
        } catch (error) {
          this.#showModalError(error);
          return;
        }
        workspace.name = project.name;
        workspace.icon = normalizeProjectIcon(project.icon);
        try {
          await this.window.gZenWorkspaces.saveWorkspace(workspace);
        } catch (error) {
          this.#showModalError(error);
          return;
        }
        await this.#reconcileNow("project-relinked");
        this.#toast("Project linked to workspace");
        this.#closeModal();
      });
      list.append(button);
    }
    this.#showModal({
      title: archived
        ? "Relink archived project"
        : "Link project to a workspace",
      subtitle: project.name,
      body: list,
      actions: [
        ...(archived
          ? [
              {
                label: "Create new workspace",
                variant: "primary",
                onClick: async () => {
                  this.#closeModal();
                  return this.restoreArchivedProject(project.id);
                },
              },
            ]
          : []),
        { label: "Close", variant: "ghost" },
      ],
    });
  }

  #showProjectDialog(existing = null) {
    const isEdit = !!existing;
    const project = existing ?? {
      name: "",
      description: "",
      icon: "◆",
      color: PROJECT_COLORS[0].id,
      defaultIdentityId: null,
    };
    const form = createElement(this.document, "div", {
      className: "devspace-form",
    });
    const nameInput = createElement(this.document, "input", {
      className: "devspace-input",
      attributes: {
        type: "text",
        maxlength: "80",
        placeholder: "e.g. SendRight AI",
        required: "true",
        autocomplete: "off",
      },
    });
    nameInput.value = project.name;
    const descriptionInput = createElement(this.document, "textarea", {
      className: "devspace-input devspace-textarea",
      attributes: {
        maxlength: String(MAX_DESCRIPTION_LENGTH),
        rows: "3",
        placeholder: "What belongs in this project?",
      },
    });
    descriptionInput.value = project.description || "";

    const colorRow = createElement(this.document, "div", {
      className: "devspace-color-row",
    });
    for (const color of PROJECT_COLORS) {
      const label = createElement(this.document, "label", {
        className: "devspace-color-option",
        attributes: { title: color.label },
      });
      const radio = createElement(this.document, "input", {
        attributes: {
          type: "radio",
          name: "project-color",
          value: color.id,
          "aria-label": color.label,
        },
      });
      radio.checked = color.id === project.color;
      const swatch = createElement(this.document, "span", {
        className: "devspace-color-swatch",
        style: { background: color.value },
      });
      label.append(radio, swatch);
      colorRow.append(label);
    }

    const identitySelect = createElement(this.document, "select", {
      className: "devspace-input",
    });
    identitySelect.append(
      createElement(this.document, "option", {
        attributes: { value: "" },
        text: "Default browser identity",
      })
    );
    for (const identity of this.#store.getIdentities()) {
      const option = createElement(this.document, "option", {
        attributes: { value: identity.id },
        text: identity.name,
      });
      option.selected = identity.id === project.defaultIdentityId;
      identitySelect.append(option);
    }
    form.append(
      this.#field("Project name", nameInput),
      this.#field("Project description", descriptionInput),
      this.#field("Project color", colorRow),
      this.#field("Default identity", identitySelect)
    );

    const submit = async () => {
      const projectName = nameInput.value.trim();
      if (!projectName) {
        throw new Error("Enter a project name.");
      }
      const icon = normalizeProjectIcon(existing?.icon);
      const description = descriptionInput.value.trim();
      const selectedColor =
        form.querySelector('input[name="project-color"]:checked')?.value ||
        PROJECT_COLORS[0].id;
      const defaultIdentityId = identitySelect.value || null;
      const identity = defaultIdentityId
        ? this.#store.getIdentity(defaultIdentityId)
        : null;
      const containerId = identity?.containerId ?? 0;
      if (isEdit) {
        const workspace = this.#workspaceForProject(project);
        if (workspace) {
          workspace.name = projectName;
          workspace.icon = icon;
          workspace.containerTabId = containerId;
          await this.window.gZenWorkspaces.saveWorkspace(workspace);
          this.window.gZenWorkspaces._fixIndicatorsNames(
            this.window.gZenWorkspaces.getWorkspaces()
          );
          this.window.gZenWorkspaces.updateTabsContainers();
        }
        this.#store.updateProject(project.id, {
          name: projectName,
          description,
          icon,
          color: selectedColor,
          defaultIdentityId,
        });
        await this.#reconcileNow("project-updated").catch(error =>
          console.error("DEVSPACE: project update sync failed", error)
        );
        this.#toast("Project updated");
      } else {
        if (!this.window.gZenWorkspaces.workspaceEnabled) {
          throw new Error("Workspaces are not available in this window.");
        }
        await this.#createProjectWithWorkspace({
          name: projectName,
          description,
          icon,
          color: selectedColor,
          defaultIdentityId,
          containerId,
        });
      }
      this.#renderChrome();
      this.#updateDashboard();
      return true;
    };

    this.#showModal({
      title: isEdit ? "Edit project" : "New project",
      subtitle: "Links to a native workspace.",
      body: form,
      actions: [
        { label: "Cancel", variant: "ghost" },
        {
          label: isEdit ? "Save changes" : "Create project",
          variant: "primary",
          submit: true,
          onClick: submit,
        },
      ],
    });
    if (!isEdit) {
      this.window.setTimeout(() => nameInput.focus(), 30);
    }
  }

  #field(labelText, control) {
    const label = createElement(this.document, "label", {
      className: "devspace-field",
      children: [
        createElement(this.document, "span", {
          className: "devspace-field-label",
          text: labelText,
        }),
        control,
      ],
    });
    return label;
  }

  #showResourceDialog(project, resourceId = null, presetId = null) {
    if (!project) {
      return;
    }
    const existing = resourceId
      ? this.#store.getResource(project.id, resourceId)
      : null;
    const preset = existing ? null : resourcePreset(presetId);
    const nameInput = createElement(this.document, "input", {
      className: "devspace-input",
      attributes: {
        type: "text",
        maxlength: "80",
        placeholder: "GitHub repository",
        required: "true",
        autocomplete: "off",
      },
    });
    nameInput.value = existing?.name || preset?.name || "";
    const urlInput = createElement(this.document, "input", {
      className: "devspace-input",
      attributes: {
        type: "text",
        maxlength: "4096",
        placeholder: "https://github.com/you/project",
        required: "true",
        autocomplete: "off",
        spellcheck: "false",
      },
    });
    urlInput.value = existing?.url || preset?.url || "";
    const categorySelect = createElement(this.document, "select", {
      className: "devspace-input",
    });
    for (const category of RESOURCE_CATEGORIES) {
      const option = createElement(this.document, "option", {
        attributes: { value: category },
        text: resourceCategoryLabel(category),
      });
      option.selected =
        (existing?.category || preset?.category || "other") === category;
      categorySelect.append(option);
    }
    const iconInput = createElement(this.document, "input", {
      className: "devspace-input devspace-icon-input",
      attributes: {
        type: "text",
        maxlength: "8",
        placeholder: "Optional",
        "aria-label": "Resource icon",
      },
    });
    iconInput.value = existing?.icon || "";
    const identitySelect = createElement(this.document, "select", {
      className: "devspace-input",
    });
    identitySelect.append(
      createElement(this.document, "option", {
        attributes: { value: "" },
        text: "Use project default identity",
      })
    );
    for (const identity of this.#store.getIdentities()) {
      const option = createElement(this.document, "option", {
        attributes: { value: identity.id },
        text: identity.name,
      });
      option.selected = identity.id === existing?.identityId;
      identitySelect.append(option);
    }
    const pinned = createElement(this.document, "input", {
      attributes: { type: "checkbox" },
    });
    pinned.checked = !!existing?.pinned;
    const pinLabel = createElement(this.document, "label", {
      className: "devspace-check-row",
      children: [
        pinned,
        createElement(this.document, "span", {
          text: "Pin this resource to the top of the project",
        }),
      ],
    });
    const form = createElement(this.document, "div", {
      className: "devspace-form",
      children: [
        this.#field("Name", nameInput),
        this.#field("URL", urlInput),
        this.#field("Category", categorySelect),
        this.#field("Icon (optional emoji or character)", iconInput),
        this.#field("Identity", identitySelect),
        pinLabel,
        createElement(this.document, "p", {
          className: "devspace-form-note",
          text: "URLs only. No credentials or tokens.",
        }),
      ],
    });

    const submit = () => {
      const data = {
        name: nameInput.value.trim() || urlInput.value.trim(),
        url: urlInput.value.trim(),
        category: categorySelect.value,
        icon: iconInput.value.trim(),
        identityId: identitySelect.value || null,
        pinned: pinned.checked,
      };
      if (existing) {
        this.#store.updateResource(project.id, existing.id, data);
        this.#toast("Resource updated");
      } else {
        this.#store.addResource(project.id, data);
        this.#toast("Resource added");
      }
      this.#renderChrome();
      return true;
    };

    this.#showModal({
      title: existing ? "Edit resource" : "Add resource",
      subtitle: project.name,
      body: form,
      actions: [
        { label: "Cancel", variant: "ghost" },
        {
          label: existing ? "Save resource" : "Add resource",
          variant: "primary",
          submit: true,
          onClick: submit,
        },
      ],
    });
  }

  #deleteResource(project, resourceId) {
    const resource = this.#store.getResource(project.id, resourceId);
    if (!resource) {
      return;
    }
    this.#confirm({
      title: `Remove “${resource.name}”?`,
      body: "This removes the saved resource from DEVSPACE. It does not clear cookies, site data, or browser history.",
      confirmLabel: "Remove resource",
      danger: true,
    }).then(confirmed => {
      if (!confirmed) {
        return;
      }
      this.#store.removeResource(project.id, resourceId);
      this.#renderChrome();
      this.#toast("Resource removed");
    });
  }

  #toggleResourcePin(projectId, resourceId) {
    const resource = this.#store.getResource(projectId, resourceId);
    if (!resource) {
      return;
    }
    this.#store.updateResource(projectId, resourceId, {
      pinned: !resource.pinned,
    });
    this.#renderChrome();
  }

  #moveResource(projectId, resourceId, direction) {
    const resources = this.#store.getResources(projectId);
    const index = resources.findIndex(resource => resource.id === resourceId);
    const target = index + direction;
    if (index < 0 || target < 0 || target >= resources.length) {
      return;
    }
    const [resource] = resources.splice(index, 1);
    resources.splice(target, 0, resource);
    this.#store.reorderResources(
      projectId,
      resources.map(item => item.id)
    );
    this.#renderChrome();
  }

  async openResource(projectId, resourceId, identityId = undefined) {
    const project = this.#store.getProject(projectId);
    const resource = this.#store.getResource(projectId, resourceId);
    if (!project || !resource) {
      this.#toast("That resource no longer exists.", "error");
      return;
    }
    if (this.#currentProject()?.id !== project.id) {
      const switched = await this.switchProject(project.id);
      if (!switched) {
        return;
      }
    }
    let chosenIdentity;
    if (identityId === undefined) {
      chosenIdentity = resource.identityId
        ? this.#store.getIdentity(resource.identityId)
        : this.#store.getIdentity(project.defaultIdentityId);
    } else if (identityId === null) {
      chosenIdentity = null;
    } else {
      chosenIdentity = this.#store.getIdentity(identityId);
    }
    let userContextId = chosenIdentity?.containerId ?? 0;
    if (userContextId && !this.#containerExists(userContextId)) {
      this.#toast(
        "That identity no longer exists. Opening with the default browser identity.",
        "error"
      );
      userContextId = 0;
      chosenIdentity = null;
    }
    this.#store.recordResourceOpen(project.id, resource.id);
    this.#openTab(resource.url, {
      userContextId,
      pinned: false,
      inBackground: false,
    });
    this.#renderChrome();
    this.#closeModal();
  }

  #containerExists(containerId) {
    try {
      return !!lazy.ContextualIdentityService.getPublicIdentityFromId(
        containerId
      );
    } catch {
      return false;
    }
  }

  #openTab(
    url,
    { userContextId = 0, pinned = false, inBackground = false } = {}
  ) {
    const principal = Services.scriptSecurityManager.getSystemPrincipal();
    const options = {
      triggeringPrincipal: principal,
      inBackground,
      skipAnimation: true,
      allowThirdPartyFixup: false,
      relatedToCurrent: true,
    };
    if (userContextId) {
      options.userContextId = userContextId;
    }
    const tab = this.window.gBrowser.addTab(url, options);
    tab.setAttribute("devspace-opened-tab", "true");
    if (pinned) {
      this.window.gBrowser.pinTab(tab);
    }
    if (!inBackground) {
      this.window.gBrowser.selectedTab = tab;
      this.#updateDashboard();
    }
    return tab;
  }

  #showIdentityPicker(projectId, resourceId) {
    const project = this.#store.getProject(projectId);
    const resource = this.#store.getResource(projectId, resourceId);
    if (!project || !resource) {
      return;
    }
    const list = createElement(this.document, "div", {
      className: "devspace-identity-picker",
    });
    const identities = this.#store.getIdentities();
    list.append(
      createElement(this.document, "button", {
        className: "devspace-action-row",
        attributes: { type: "button" },
        children: [
          createElement(this.document, "span", {
            className: "devspace-identity-dot",
            style: {
              background: this.#containerColor(
                this.#store.getIdentity(project.defaultIdentityId)?.color
              ),
            },
          }),
          createElement(this.document, "span", {
            text: "Use resource or project identity",
          }),
        ],
      })
    );
    list.lastElementChild.addEventListener("click", () =>
      this.openResource(projectId, resourceId)
    );
    list.append(
      createElement(this.document, "button", {
        className: "devspace-action-row",
        attributes: { type: "button" },
        children: [
          createElement(this.document, "span", {
            className: "devspace-identity-dot",
            style: { background: "var(--devspace-muted)" },
          }),
          createElement(this.document, "span", {
            text: "Default browser identity",
          }),
        ],
      })
    );
    list.lastElementChild.addEventListener("click", () =>
      this.openResource(projectId, resourceId, null)
    );
    for (const identity of identities) {
      const row = createElement(this.document, "button", {
        className: "devspace-action-row",
        attributes: { type: "button" },
        children: [
          createElement(this.document, "span", {
            className: "devspace-identity-dot",
            style: { background: this.#containerColor(identity.color) },
          }),
          createElement(this.document, "span", { text: identity.name }),
          createElement(this.document, "small", {
            text: `${lazy.ContextualIdentityService.countContainerTabs(
              identity.containerId
            )} tabs`,
          }),
        ],
      });
      row.addEventListener("click", () =>
        this.openResource(projectId, resourceId, identity.id)
      );
      list.append(row);
    }
    if (!identities.length) {
      list.append(
        createElement(this.document, "p", {
          className: "devspace-form-note",
          text: "No container identities exist yet. Create one from Identities.",
        })
      );
    }
    this.#showModal({
      title: "Open with identity",
      subtitle: resource.name,
      body: list,
      actions: [
        {
          label: "Manage identities",
          variant: "ghost",
          onClick: () => this.openIdentityManager(),
        },
        { label: "Cancel", variant: "ghost" },
      ],
    });
  }

  async #createProjectWithWorkspace({
    name,
    description,
    icon,
    color,
    defaultIdentityId,
    containerId,
  }) {
    const manager = this.window.gZenWorkspaces;
    let workspace = null;
    try {
      await this.#runWorkspaceMutation(async () => {
        workspace = await manager.createAndSaveWorkspace(
          name,
          icon,
          false,
          containerId
        );
        if (!workspace?.uuid) {
          throw new Error("The project workspace could not be created.");
        }
        workspace.name = name;
        workspace.icon = icon;
        workspace.containerTabId = containerId;
        await manager.saveWorkspace(workspace);
        if (
          !manager.getWorkspaces().some(item => item.uuid === workspace.uuid)
        ) {
          throw new Error("The new workspace could not be verified.");
        }
        const existing = this.#store.getProjectByWorkspaceId(workspace.uuid);
        const saved = existing
          ? this.#store.updateProject(existing.id, {
              name,
              description,
              icon,
              color,
              defaultIdentityId,
            })
          : this.#store.createProject({
              name,
              description,
              icon,
              color,
              workspaceId: workspace.uuid,
              defaultIdentityId,
            });
        if (!saved) {
          throw new Error("Project metadata could not be created.");
        }
        this.#store.setActiveProject(saved.id);
      });
    } catch (error) {
      if (workspace?.uuid) {
        try {
          await this.#runWorkspaceMutation(() =>
            manager.removeWorkspace(workspace.uuid)
          );
        } catch (rollbackError) {
          console.error("DEVSPACE: workspace rollback failed", rollbackError);
        }
      }
      throw error;
    }
    await this.#reconcileNow("project-created");
    this.#toast("Project created");
    return workspace;
  }

  async #createWorkspaceForProject(project) {
    const manager = this.window.gZenWorkspaces;
    if (!manager?.workspaceEnabled) {
      throw new Error("Workspaces are not available in this window.");
    }
    const identity = this.#store.getIdentity(project.defaultIdentityId);
    const containerId = identity?.containerId ?? 0;
    let workspace = null;
    try {
      await this.#runWorkspaceMutation(async () => {
        workspace = await manager.createAndSaveWorkspace(
          project.name || "Project",
          normalizeProjectIcon(project.icon),
          false,
          containerId
        );
        if (!workspace?.uuid) {
          throw new Error("The project workspace could not be created.");
        }
        workspace.name = project.name || "Project";
        workspace.icon = normalizeProjectIcon(project.icon);
        workspace.containerTabId = containerId;
        await manager.saveWorkspace(workspace);
        if (
          !manager.getWorkspaces().some(item => item.uuid === workspace.uuid)
        ) {
          throw new Error("The new workspace could not be verified.");
        }
        const updated = this.#store.updateProject(project.id, {
          workspaceId: workspace.uuid,
          defaultIdentityId: identity?.id ?? null,
        });
        if (!updated) {
          throw new Error(
            "The project could not be linked to the new workspace."
          );
        }
        this.#store.setActiveProject(project.id);
      });
    } catch (error) {
      if (workspace?.uuid) {
        try {
          await this.#runWorkspaceMutation(() =>
            manager.removeWorkspace(workspace.uuid)
          );
        } catch (rollbackError) {
          console.error("DEVSPACE: workspace rollback failed", rollbackError);
        }
      }
      throw error;
    }
    return workspace;
  }

  async switchProject(projectId) {
    const project = this.#store.getProject(projectId);
    if (!project) {
      return false;
    }
    if (project.archivedAt) {
      this.#toast(
        "Restore this archived project before switching to it.",
        "error"
      );
      return false;
    }
    const previous = this.#currentProject();
    if (previous && previous.id !== project.id) {
      this.saveProjectSnapshot(previous, "switch");
    }
    let workspace = this.#workspaceForProject(project);
    if (!workspace) {
      try {
        workspace = await this.#createWorkspaceForProject(project);
      } catch (error) {
        console.error(
          "DEVSPACE: could not create a workspace for project",
          error
        );
        workspace = null;
      }
      if (!workspace) {
        this.#toast(
          "This project is not linked to a workspace and one could not be created.",
          "error"
        );
        return false;
      }
    }
    await this.window.gZenWorkspaces.changeWorkspaceWithID(workspace.uuid);
    this.#store.setActiveProject(project.id);
    await this.#reconcileNow("project-switch").catch(error =>
      console.error("DEVSPACE: project switch sync failed", error)
    );
    this.#renderChrome();
    this.#updateDashboard();
    return true;
  }

  saveProjectSnapshot(project = null, reason = "manual") {
    const target = project ?? this.#currentProject();
    if (!target?.workspaceId) {
      if (reason === "manual") {
        this.#toast(
          "This project has no linked workspace to snapshot.",
          "error"
        );
      }
      return null;
    }
    const tabs = this.#projectTabs(target)
      .filter(tab => !tab.hasAttribute("zen-empty-tab"))
      .filter(tab => !tab.hasAttribute("zen-essential"))
      .map(tab => ({
        url: tabURI(tab),
        title: tabLabel(tab),
        pinned: !!tab.pinned,
        userContextId: tabContainerId(tab),
        active: tab === this.window.gBrowser.selectedTab,
      }))
      .filter(tab => !!tab.url);
    if (!tabs.length) {
      if (reason === "manual") {
        this.#toast(
          "There are no web tabs in this project to snapshot.",
          "error"
        );
      }
      return null;
    }
    const snapshot = this.#store.addSnapshot(
      target.id,
      target.workspaceId,
      tabs
    );
    if (reason === "manual") {
      this.#toast(
        `Snapshot saved with ${tabs.length} tab${tabs.length === 1 ? "" : "s"}`
      );
      this.#renderChrome();
    }
    return snapshot;
  }

  #startAutoSnapshots() {
    this.#autoSnapshotTimer = this.window.setInterval(
      () => {
        if (!this.#store.getSettings().autoSnapshot) {
          return;
        }
        if (this.document.hidden) {
          return;
        }
        const project = this.#currentProject();
        if (project) {
          this.saveProjectSnapshot(project, "auto");
        }
      },
      2 * 60 * 1000
    );
  }

  #scheduleRecoveryCheck() {
    this.window.requestIdleCallback(() => this.#handleRecovery(), {
      timeout: 3000,
    });
  }

  #handleRecovery() {
    if (this.#destroyed || !this.#initialized) {
      return;
    }
    const recovery = this.#store.getRecoveryInfo();
    if (recovery.readOnly) {
      this.#toast(
        "This DEVSPACE profile was written by a newer schema. Metadata is read-only; update DEVSPACE to edit it.",
        "error"
      );
      return;
    }
    if (recovery.load.migratedFrom !== null) {
      this.#toast(
        `DEVSPACE updated project data from schema ${recovery.load.migratedFrom} to ${this.#store.getSchemaVersion()}.`
      );
    }
    if (recovery.load.recovered) {
      this.#toast(
        "DEVSPACE recovered its project data from the last known-good backup.",
        "warning"
      );
    }
    if (!recovery.needsRecovery) {
      return;
    }
    if (!this.#store.getSettings().autoRecovery) {
      this.#toast(
        "DEVSPACE restarted after an unclean shutdown. Automatic recovery snapshots are disabled.",
        "warning"
      );
      return;
    }
    const project = this.#currentProject();
    this.#store.dismissRecovery();
    if (!project) {
      this.#toast(
        "DEVSPACE restarted after an unclean shutdown. No active project was available for recovery.",
        "warning"
      );
      return;
    }
    const snapshot = this.saveProjectSnapshot(project, "crash-recovery");
    this.#toast(
      snapshot
        ? `Recovered after an unclean shutdown; saved a ${snapshot.tabs.length}-tab recovery snapshot.`
        : "Recovered after an unclean shutdown. No project tabs were available to snapshot.",
      "warning"
    );
  }

  #scheduleLastProjectRestore() {
    const settings = this.#store.getSettings();
    if (!settings.restoreLastProject) {
      return;
    }
    let normalWindows = 0;
    for (const browserWindow of Services.wm.getEnumerator(
      "navigator:browser"
    )) {
      if (
        !browserWindow.closed &&
        !lazy.PrivateBrowsingUtils.isWindowPrivate(browserWindow)
      ) {
        normalWindows++;
      }
    }
    if (normalWindows > 1) {
      return;
    }
    this.window.requestIdleCallback(
      () => {
        const savedProject = this.#store.getActiveProject();
        if (!savedProject) {
          return;
        }
        const workspace = this.#workspaceForProject(savedProject);
        if (!workspace) {
          return;
        }
        const activeInThisWindow = this.#currentProject();
        if (activeInThisWindow?.id !== savedProject.id) {
          this.window.gZenWorkspaces.changeWorkspaceWithID(workspace.uuid);
        }
        this.#store.setActiveProject(savedProject.id);
      },
      { timeout: 3000 }
    );
  }

  openSnapshotManager(projectId = null) {
    const project = projectId
      ? this.#store.getProject(projectId)
      : this.#currentProject();
    if (!project) {
      return;
    }
    const snapshots = this.#store.getSnapshots(project.id);
    const body = createElement(this.document, "div", {
      className: "devspace-snapshot-list",
    });
    if (!snapshots.length) {
      body.append(
        createElement(this.document, "div", {
          className: "devspace-empty-inline",
          text: "No snapshots yet. Use Save snapshot on the dashboard, or switch projects to create one automatically.",
        })
      );
    }
    for (const snapshot of snapshots) {
      const row = createElement(this.document, "div", {
        className: "devspace-snapshot-row",
        children: [
          createElement(this.document, "div", {
            className: "devspace-snapshot-info",
            children: [
              createElement(this.document, "strong", {
                text: `${snapshot.tabs.length} tabs`,
              }),
              createElement(this.document, "span", {
                text: `${formatRelativeTime(snapshot.createdAt)} · ${snapshot.tabs.filter(t => t.pinned).length} pinned`,
              }),
            ],
          }),
          createElement(this.document, "button", {
            className: "devspace-button",
            attributes: { type: "button" },
            children: [
              zenIcon(
                this.document,
                "arrow-rotate-anticlockwise",
                "devspace-icon"
              ),
              createElement(this.document, "span", { text: "Restore" }),
            ],
          }),
        ],
      });
      row.lastElementChild.addEventListener("click", () =>
        this.restoreSnapshot(project, snapshot)
      );
      body.append(row);
    }
    this.#showModal({
      title: "Project snapshots",
      subtitle: "Saved tab URLs and identity hints.",
      body,
      actions: [
        {
          label: "Save a snapshot now",
          variant: "ghost",
          onClick: async () => {
            this.saveProjectSnapshot(project, "manual");
            this.openSnapshotManager(project.id);
            return false;
          },
        },
        { label: "Close", variant: "ghost" },
      ],
    });
  }

  async restoreSnapshot(project, snapshot) {
    const workspace = this.#workspaceForProject(project);
    if (!workspace) {
      this.#toast("This project has no linked workspace.", "error");
      return;
    }
    const confirmed = await this.#confirm({
      title: "Restore this project snapshot?",
      body: "This closes the project's current web tabs and reopens the snapshot in the same workspace. History, bookmarks, cookies, and container storage are not deleted.",
      confirmLabel: "Restore snapshot",
      danger: true,
    });
    if (!confirmed) {
      return;
    }
    this.#closeModal();
    if (this.#currentProject()?.id !== project.id) {
      await this.switchProject(project.id);
    }
    if (this.#currentProject()?.id !== project.id) {
      this.#toast(
        "The snapshot’s project is not linked to a workspace.",
        "error"
      );
      return;
    }
    const projectTabs = this.#projectTabs(project).filter(
      tab =>
        !tab.hasAttribute("zen-empty-tab") && !tab.hasAttribute("zen-essential")
    );
    // Keep the current tabs recoverable before closing anything. If opening
    // the snapshot fails halfway, the user still has this pre-restore state.
    this.saveProjectSnapshot(project, "pre-restore");
    const restored = [];
    const restoredIndexes = new Map();
    let missingIdentities = 0;
    let failedTabs = 0;
    for (let index = 0; index < snapshot.tabs.length; index++) {
      const tabData = snapshot.tabs[index];
      const url = sanitizeSnapshotUrl(tabData.url);
      if (!url) {
        failedTabs++;
        continue;
      }
      let userContextId = tabData.userContextId || 0;
      if (userContextId && !this.#containerExists(userContextId)) {
        userContextId = 0;
        missingIdentities++;
      }
      try {
        const tab = this.#openTab(url, {
          userContextId,
          pinned: tabData.pinned,
          inBackground: true,
        });
        restoredIndexes.set(index, tab);
        restored.push(tab);
      } catch (error) {
        console.error("DEVSPACE: failed to restore a snapshot tab", error);
        failedTabs++;
      }
    }
    if (!restored.length) {
      this.#toast(
        "The snapshot could not open any tabs. The current project tabs were left open.",
        "error"
      );
      return;
    }
    // Only close the old tabs after the new set has been created. This avoids
    // an empty project if the browser refuses one of the snapshot URLs.
    for (const tab of projectTabs) {
      if (!tab.closing) {
        this.window.gBrowser.removeTab(tab, { animate: false });
      }
    }
    const activeIndex = Number.isInteger(snapshot.activeTabIndex)
      ? snapshot.activeTabIndex
      : 0;
    const activeTab = restoredIndexes.get(activeIndex) ?? restored[0] ?? null;
    if (activeTab) {
      this.window.gBrowser.selectedTab = activeTab;
    }
    this.#renderChrome();
    this.#updateDashboard();
    const notes = [];
    if (missingIdentities) {
      notes.push(
        `${missingIdentities} tab${missingIdentities === 1 ? "" : "s"} used the default identity`
      );
    }
    if (failedTabs) {
      notes.push(
        `${failedTabs} tab${failedTabs === 1 ? "" : "s"} could not be reopened`
      );
    }
    this.#toast(
      notes.length
        ? `Snapshot restored with ${restored.length} tab${restored.length === 1 ? "" : "s"}; ${notes.join("; ")}`
        : `Snapshot restored with ${restored.length} tab${restored.length === 1 ? "" : "s"}`
    );
  }

  openIdentityManager() {
    if (!Services.prefs.getBoolPref("privacy.userContext.enabled", false)) {
      const body = createElement(this.document, "div", {
        className: "devspace-empty-state devspace-empty-state-small",
        children: [
          createElement(this.document, "h3", {
            text: "Containers are disabled",
          }),
          createElement(this.document, "p", {
            text: "DEVSPACE identities use Firefox containers. Enabling containers lets the same site hold separate logins in each identity.",
          }),
        ],
      });
      const enableButton = createElement(this.document, "button", {
        className: "devspace-button devspace-button-primary",
        attributes: { type: "button" },
        text: "Enable containers",
      });
      enableButton.addEventListener("click", () => {
        Services.prefs.setBoolPref("privacy.userContext.enabled", true);
        this.#syncIdentities();
        this.openIdentityManager();
      });
      body.append(enableButton);
      this.#showModal({
        title: "Identities",
        subtitle: "Identity isolation is provided by Firefox containers.",
        body,
        actions: [{ label: "Close", variant: "ghost" }],
      });
      return;
    }

    this.#syncIdentities();
    const identities = this.#store.getIdentities();
    const body = createElement(this.document, "div", {
      className: "devspace-identity-manager",
    });
    body.append(
      createElement(this.document, "p", {
        className: "devspace-form-note",
        text: "Containers isolate cookies and site data. Extensions and downloads are shared.",
      })
    );
    for (const identity of identities) {
      const tabCount = lazy.ContextualIdentityService.countContainerTabs(
        identity.containerId
      );
      const iconUrl =
        lazy.ContextualIdentityService.getContainerIconURL(identity.icon) ?? "";
      const row = createElement(this.document, "div", {
        className: "devspace-identity-row",
        children: [
          createElement(this.document, "span", {
            className: "devspace-identity-avatar",
            style: {
              "--devspace-identity-color": this.#containerColor(identity.color),
            },
            children: [
              iconImage(
                this.document,
                iconUrl,
                "devspace-identity-avatar-icon"
              ),
            ],
          }),
          createElement(this.document, "div", {
            className: "devspace-identity-text",
            children: [
              createElement(this.document, "strong", {
                text: identity.name,
              }),
              createElement(this.document, "span", {
                text: `${tabCount} open tab${tabCount === 1 ? "" : "s"} · container ${identity.containerId}`,
              }),
            ],
          }),
        ],
      });
      const edit = createElement(this.document, "button", {
        className: "devspace-icon-button",
        attributes: {
          type: "button",
          title: "Edit identity",
          "aria-label": "Edit identity",
        },
        children: [zenIcon(this.document, "edit-theme", "devspace-icon")],
      });
      edit.addEventListener("click", () => this.#showIdentityDialog(identity));
      const remove = createElement(this.document, "button", {
        className: "devspace-icon-button devspace-icon-danger",
        attributes: {
          type: "button",
          title: "Delete identity",
          "aria-label": "Delete identity",
        },
        children: [zenIcon(this.document, "trash", "devspace-icon")],
      });
      remove.addEventListener("click", () => this.#deleteIdentity(identity));
      row.append(edit, remove);
      body.append(row);
    }
    if (!identities.length) {
      body.append(
        createElement(this.document, "div", {
          className: "devspace-empty-inline",
          text: "No identities yet. Create one to separate personal, college, and client sessions.",
        })
      );
    }
    const add = createElement(this.document, "button", {
      className: "devspace-button devspace-button-primary",
      attributes: { type: "button" },
      text: "New identity",
    });
    add.addEventListener("click", () => this.#showIdentityDialog());
    body.append(add);
    this.#showModal({
      title: "Identities",
      subtitle: "Firefox containers, not profiles.",
      body,
      actions: [{ label: "Close", variant: "ghost" }],
    });
  }

  #showIdentityDialog(existing = null) {
    if (!Services.prefs.getBoolPref("privacy.userContext.enabled", false)) {
      this.openIdentityManager();
      return;
    }
    this.#syncIdentities();
    const nameInput = createElement(this.document, "input", {
      className: "devspace-input",
      attributes: {
        type: "text",
        maxlength: "80",
        placeholder: "e.g. Client",
        autocomplete: "off",
      },
    });
    nameInput.value = existing?.name || "";
    let icons = [
      "fingerprint",
      "briefcase",
      "dollar",
      "cart",
      "circle",
      "gift",
      "food",
      "vacation",
      "tree",
    ];
    let colors = [
      "blue",
      "turquoise",
      "green",
      "yellow",
      "orange",
      "red",
      "pink",
      "purple",
      "toolbar",
    ];
    try {
      icons = lazy.ContextualIdentityService.containerIcons;
      colors = lazy.ContextualIdentityService.containerColors;
    } catch {
      // Keep the known fallback names if the service changes.
    }
    const iconSelect = createElement(this.document, "select", {
      className: "devspace-input",
    });
    for (const icon of icons) {
      const option = createElement(this.document, "option", {
        attributes: { value: icon },
        text: icon,
      });
      option.selected = icon === (existing?.icon || "fingerprint");
      iconSelect.append(option);
    }
    const colorSelect = createElement(this.document, "select", {
      className: "devspace-input",
    });
    for (const color of colors) {
      const option = createElement(this.document, "option", {
        attributes: { value: color },
        text: color,
      });
      option.selected = color === (existing?.color || "blue");
      colorSelect.append(option);
    }
    const form = createElement(this.document, "div", {
      className: "devspace-form",
      children: [
        this.#field("Identity name", nameInput),
        this.#field("Icon", iconSelect),
        this.#field("Color", colorSelect),
        createElement(this.document, "p", {
          className: "devspace-form-note",
          text: "This identity is a Firefox container. Deleting it later closes its tabs and deletes the site data stored in that container.",
        }),
      ],
    });
    const submit = () => {
      const identityName = nameInput.value.trim();
      if (!identityName) {
        throw new Error("Enter an identity name.");
      }
      if (existing) {
        const updated = lazy.ContextualIdentityService.update(
          existing.containerId,
          identityName,
          iconSelect.value,
          colorSelect.value
        );
        if (!updated) {
          throw new Error("The container could not be updated.");
        }
        this.#toast("Identity updated");
      } else {
        const identity = lazy.ContextualIdentityService.create(
          identityName,
          iconSelect.value,
          colorSelect.value
        );
        if (!identity?.userContextId) {
          throw new Error("The container could not be created.");
        }
        this.#toast("Identity created");
      }
      this.#syncIdentities();
      this.#renderChrome();
      this.openIdentityManager();
      return false;
    };
    this.#showModal({
      title: existing ? "Edit identity" : "New identity",
      subtitle:
        "Backed by the browser's contextual identity (container) service.",
      body: form,
      actions: [
        { label: "Cancel", variant: "ghost" },
        {
          label: existing ? "Save identity" : "Create identity",
          variant: "primary",
          submit: true,
          onClick: submit,
        },
      ],
    });
  }

  async #deleteIdentity(identity) {
    const count = lazy.ContextualIdentityService.countContainerTabs(
      identity.containerId
    );
    const confirmed = await this.#confirm({
      title: `Delete “${identity.name}”?`,
      body:
        count > 0
          ? `This closes ${count} open tab${count === 1 ? "" : "s"} in this identity and deletes the site data stored in its container. Other identities and browser history are unaffected.`
          : "This deletes the container and any site data stored in it. Other identities and browser history are unaffected.",
      confirmLabel: "Delete identity",
      danger: true,
    });
    if (!confirmed) {
      return;
    }
    if (count > 0) {
      await lazy.ContextualIdentityService.closeContainerTabs(
        identity.containerId
      );
    }
    if (!lazy.ContextualIdentityService.remove(identity.containerId)) {
      this.#toast("The browser could not delete this identity.", "error");
      return;
    }
    this.#syncIdentities();
    this.#renderChrome();
    this.#toast("Identity deleted");
    this.openIdentityManager();
  }

  #showModal({ title, subtitle = "", body, actions = [], wide = false }) {
    this.#closeModal();
    const layer = this.#overlayRoot.querySelector("#devspace-modal-layer");
    const modal = layer.querySelector(".devspace-modal");
    const titleElement = layer.querySelector("#devspace-modal-title");
    const subtitleElement = layer.querySelector("#devspace-modal-subtitle");
    const bodyElement = layer.querySelector("#devspace-modal-body");
    const footer = layer.querySelector("#devspace-modal-footer");
    titleElement.textContent = title;
    subtitleElement.textContent = subtitle;
    subtitleElement.hidden = !subtitle;
    bodyElement.replaceChildren(body);
    footer.replaceChildren();
    modal.classList.toggle("is-wide", !!wide);
    layer.hidden = false;
    this.#modalState = { layer, modal, onClose: null };

    const closeButton = layer.querySelector(".devspace-modal-close");
    closeButton.onclick = () => this.#closeModal();
    layer.querySelector(".devspace-modal-backdrop").onclick = () =>
      this.#closeModal();

    const primary = actions.find(action => action.submit);
    const variantClass = {
      primary: " devspace-button-primary",
      danger: " devspace-button-danger",
      ghost: " devspace-button-ghost",
    };
    for (const action of actions) {
      const button = createElement(this.document, "button", {
        className: `devspace-button${variantClass[action.variant] ?? ""}`,
        attributes: {
          type: action.submit ? "submit" : "button",
        },
        text: action.label,
      });
      button.addEventListener("click", async event => {
        if (action.submit) {
          event.preventDefault();
        }
        button.disabled = true;
        try {
          const result = await action.onClick?.(event);
          if (result !== false) {
            this.#closeModal();
          } else {
            button.disabled = false;
          }
        } catch (error) {
          button.disabled = false;
          this.#showModalError(error);
        }
      });
      footer.append(button);
    }

    layer.onkeydown = event => {
      if (
        event.key === "Enter" &&
        primary &&
        event.target.tagName !== "TEXTAREA" &&
        event.target.tagName !== "BUTTON" &&
        event.target.tagName !== "A"
      ) {
        event.preventDefault();
        footer.querySelector('button[type="submit"]')?.click();
      }
    };

    const focusTarget = bodyElement.querySelector(
      "input:not([type=hidden]), select, textarea, button"
    );
    this.window.setTimeout(() => focusTarget?.focus(), 30);
    return { close: () => this.#closeModal() };
  }

  #showModalError(error) {
    const body = this.#overlayRoot.querySelector("#devspace-modal-body");
    if (!body) {
      return;
    }
    body.querySelector(".devspace-form-error")?.remove();
    const message = createElement(this.document, "div", {
      className: "devspace-form-error",
      text: error?.message || "Something went wrong.",
      attributes: { role: "alert" },
    });
    body.prepend(message);
  }

  #closeModal() {
    if (!this.#overlayRoot) {
      return;
    }
    const layer = this.#overlayRoot.querySelector("#devspace-modal-layer");
    if (!layer || layer.hidden) {
      this.#modalState = null;
      return;
    }
    layer.hidden = true;
    const body = layer.querySelector("#devspace-modal-body");
    body.replaceChildren();
    layer.querySelector("#devspace-modal-footer").replaceChildren();
    this.#modalState = null;
    this.#tabManagerState = null;
  }

  #confirm({
    title,
    body,
    confirmLabel = "Confirm",
    danger = false,
    cancelLabel = "Cancel",
  }) {
    if (this.#confirmState) {
      this.#settleConfirm(false);
    }
    const layer = this.#overlayRoot.querySelector("#devspace-confirm-layer");
    layer.querySelector("#devspace-confirm-title").textContent = title;
    layer.querySelector("#devspace-confirm-body").textContent = body;
    const cancel = layer.querySelector("[data-confirm-cancel]");
    const accept = layer.querySelector("[data-confirm-accept]");
    cancel.textContent = cancelLabel;
    accept.textContent = confirmLabel;
    accept.classList.toggle("devspace-button-danger", danger);
    accept.classList.toggle("devspace-button-primary", !danger);
    layer.hidden = false;
    return new Promise(resolve => {
      this.#confirmState = { resolve };
      this.window.setTimeout(() => cancel.focus(), 20);
    });
  }

  #settleConfirm(value) {
    const state = this.#confirmState;
    if (!state) {
      return;
    }
    this.#confirmState = null;
    const layer = this.#overlayRoot.querySelector("#devspace-confirm-layer");
    if (layer) {
      layer.hidden = true;
    }
    state.resolve(value);
  }

  #toast(message, type = "info") {
    const stack = this.#overlayRoot?.querySelector("#devspace-toast-stack");
    if (!stack) {
      return;
    }
    const toast = createElement(this.document, "div", {
      className: `devspace-toast devspace-toast-${type}`,
      text: message,
      attributes: { role: "status" },
    });
    stack.append(toast);
    this.window.setTimeout(() => toast.remove(), 3500);
  }

  openTabManager(projectId = null) {
    const project = projectId
      ? this.#store.getProject(projectId)
      : this.#currentProject();
    const initialProjectId = project?.id ?? null;
    const body = createElement(this.document, "div", {
      className: "devspace-tab-manager",
    });
    const toolbarElement = createElement(this.document, "div", {
      className: "devspace-tab-toolbar",
    });
    const search = createElement(this.document, "input", {
      className: "devspace-input devspace-tab-search",
      attributes: {
        type: "search",
        placeholder: "Search open tabs",
        "aria-label": "Search open tabs",
      },
    });
    const projectSelect = createElement(this.document, "select", {
      className: "devspace-input devspace-tab-project-filter",
      attributes: { "aria-label": "Filter tabs by project" },
    });
    projectSelect.append(
      createElement(this.document, "option", {
        attributes: { value: "" },
        text: "All projects",
      })
    );
    for (const item of this.#store.getActiveProjects()) {
      const option = createElement(this.document, "option", {
        attributes: { value: item.id },
        text: item.name,
      });
      option.selected = item.id === initialProjectId;
      projectSelect.append(option);
    }
    const measure = createElement(this.document, "button", {
      className: "devspace-button",
      attributes: { type: "button" },
      text: "Measure memory",
    });
    toolbarElement.append(search, projectSelect, measure);
    body.append(
      toolbarElement,
      createElement(this.document, "div", {
        className: "devspace-tab-summary",
        attributes: { id: "devspace-tab-summary" },
      }),
      createElement(this.document, "div", {
        className: "devspace-tab-list",
        attributes: { id: "devspace-tab-list" },
      }),
      createElement(this.document, "div", {
        className: "devspace-tab-subsection",
        attributes: { id: "devspace-duplicate-section" },
      }),
      createElement(this.document, "div", {
        className: "devspace-tab-subsection",
        attributes: { id: "devspace-parked-section" },
      })
    );
    search.addEventListener("input", () => {
      if (!this.#tabManagerState) {
        return;
      }
      this.#tabManagerState.query = search.value.trim().toLowerCase();
      this.#renderTabManagerList();
    });
    projectSelect.addEventListener("change", () => {
      if (!this.#tabManagerState) {
        return;
      }
      this.#tabManagerState.projectId = projectSelect.value || null;
      this.#renderTabManagerList();
    });
    measure.addEventListener("click", () => this.#measureMemory());
    this.#showModal({
      title: "Tab manager",
      subtitle: "Manage project tabs and parked sessions.",
      body,
      wide: true,
      actions: [
        {
          label: "Unload inactive",
          variant: "ghost",
          onClick: async () => {
            await this.#bulkUnloadInactive();
            return false;
          },
        },
        {
          label: "Close inactive",
          variant: "ghost",
          onClick: async () => {
            await this.#bulkCloseInactive();
            return false;
          },
        },
        {
          label: "Reopen closed tab",
          variant: "ghost",
          onClick: () => {
            if (lazy.SessionStore.getClosedTabCountForWindow(this.window) > 0) {
              lazy.SessionStore.undoCloseTab(this.window, 0);
            } else {
              this.#toast("There are no recently closed tabs.", "error");
            }
            return false;
          },
        },
        { label: "Close", variant: "ghost" },
      ],
    });
    this.#tabManagerState = {
      projectId: initialProjectId,
      query: "",
      memory: null,
      measuring: false,
    };
    this.#renderTabManagerList();
  }

  #tabProject(tab) {
    const workspaceId = tab.getAttribute("zen-workspace-id");
    if (!workspaceId) {
      return null;
    }
    return this.#store.getProjectByWorkspaceId(workspaceId);
  }

  #renderTabManagerList() {
    const state = this.#tabManagerState;
    if (!state) {
      return;
    }
    const list = this.#overlayRoot?.querySelector("#devspace-tab-list");
    if (!list) {
      return;
    }
    const allTabs = Array.from(this.window.gBrowser.tabs).filter(
      tab => !tab.closing
    );
    const projectTabs = allTabs.filter(tab => {
      const project = this.#tabProject(tab);
      return project && (!state.projectId || project.id === state.projectId);
    });
    const query = state.query;
    const visible = projectTabs.filter(tab => {
      if (!query) {
        return true;
      }
      return `${tabLabel(tab)} ${tabURI(tab)}`.toLowerCase().includes(query);
    });
    const manage = this.#store
      .getActiveProjects()
      .filter(p => !state.projectId || p.id === state.projectId);
    const summary = this.#overlayRoot.querySelector("#devspace-tab-summary");
    if (summary) {
      summary.replaceChildren(
        createElement(this.document, "span", {
          text: `${visible.length} of ${projectTabs.length} project tabs`,
        }),
        createElement(this.document, "span", {
          text: `${projectTabs.filter(t => t.hasAttribute("pending")).length} unloaded`,
        }),
        createElement(this.document, "span", {
          text: `${manage.length} project${manage.length === 1 ? "" : "s"} in filter`,
        })
      );
    }
    list.replaceChildren(...visible.map(tab => this.#createTabRow(tab)));
    if (!visible.length) {
      list.append(
        createElement(this.document, "div", {
          className: "devspace-empty-inline",
          text: "No matching tabs.",
        })
      );
    }
    const duplicates = groupDuplicateTabs(
      projectTabs.map(tab => ({
        tab,
        url: tabURI(tab),
        userContextId: tabContainerId(tab),
      }))
    );
    const duplicateSection = this.#overlayRoot.querySelector(
      "#devspace-duplicate-section"
    );
    duplicateSection.replaceChildren();
    if (duplicates.length) {
      duplicateSection.append(
        createElement(this.document, "h3", {
          text: `Duplicate tabs · ${duplicates.length} group${duplicates.length === 1 ? "" : "s"}`,
        })
      );
      for (const group of duplicates) {
        const row = createElement(this.document, "div", {
          className: "devspace-duplicate-row",
          children: [
            createElement(this.document, "span", {
              text: `${group.length} × ${this.#displayUrl(tabURI(group[0].tab))}`,
            }),
            createElement(this.document, "button", {
              className: "devspace-button devspace-button-small",
              attributes: { type: "button" },
              text: "Close duplicates",
            }),
          ],
        });
        row.lastElementChild.addEventListener("click", () =>
          this.#closeDuplicateGroup(group)
        );
        duplicateSection.append(row);
      }
    }

    const parkedSection = this.#overlayRoot.querySelector(
      "#devspace-parked-section"
    );
    const parked = this.#store.getParkedTabs(state.projectId);
    parkedSection.replaceChildren();
    const parkedHeading = createElement(this.document, "div", {
      className: "devspace-parked-heading",
      children: [
        createElement(this.document, "h3", {
          text: `Parked tabs · ${parked.length}`,
        }),
      ],
    });
    if (parked.length) {
      const restoreAll = createElement(this.document, "button", {
        className: "devspace-button devspace-button-small",
        attributes: { type: "button" },
        text: "Restore all",
      });
      restoreAll.addEventListener("click", () =>
        this.#restoreAllParkedTabs(state.projectId)
      );
      parkedHeading.append(restoreAll);
    }
    parkedSection.append(parkedHeading);
    if (!parked.length) {
      parkedSection.append(
        createElement(this.document, "p", {
          className: "devspace-form-note",
          text: "Parked tabs are closed tabs with a restorable URL. They do not use page memory.",
        })
      );
    }
    for (const item of parked) {
      const row = createElement(this.document, "div", {
        className: "devspace-parked-row",
        children: [
          createElement(this.document, "div", {
            className: "devspace-parked-text",
            children: [
              createElement(this.document, "strong", {
                text: item.title || this.#displayUrl(item.url),
              }),
              createElement(this.document, "small", {
                text: `${this.#displayUrl(item.url)} · ${formatRelativeTime(item.createdAt)}`,
              }),
            ],
          }),
          createElement(this.document, "button", {
            className: "devspace-button devspace-button-small",
            attributes: { type: "button" },
            children: [
              zenIcon(
                this.document,
                "arrow-rotate-anticlockwise",
                "devspace-icon"
              ),
              createElement(this.document, "span", { text: "Restore" }),
            ],
          }),
          createElement(this.document, "button", {
            className: "devspace-icon-button devspace-icon-danger",
            attributes: { type: "button", "aria-label": "Forget parked tab" },
            children: [zenIcon(this.document, "trash", "devspace-icon")],
          }),
        ],
      });
      const [restore, forget] = row.querySelectorAll("button");
      restore.addEventListener("click", () => this.#restoreParkedTab(item));
      forget.addEventListener("click", () => {
        this.#store.removeParkedTab(item.id);
        this.#renderTabManagerList();
      });
      parkedSection.append(row);
    }
    this.#renderMemorySummary();
  }

  #createTabRow(tab) {
    const project = this.#tabProject(tab);
    const identity = this.#store.getIdentityByContainerId(tabContainerId(tab));
    const row = createElement(this.document, "div", {
      className: `devspace-tab-row${tab.pinned ? " is-pinned" : ""}`,
      children: [
        createElement(this.document, "button", {
          className: "devspace-tab-main",
          attributes: { type: "button" },
          children: [
            createElement(this.document, "span", {
              className: `devspace-tab-status${tab.hasAttribute("pending") ? " is-unloaded" : ""}`,
              title: tab.hasAttribute("pending") ? "Unloaded" : "Loaded",
            }),
            createElement(this.document, "span", {
              className: "devspace-tab-text",
              children: [
                createElement(this.document, "strong", {
                  text: tabLabel(tab),
                }),
                createElement(this.document, "small", {
                  text: `${project?.name ?? "Unassigned"} · ${this.#displayUrl(tabURI(tab))}`,
                }),
              ],
            }),
            identity
              ? this.#badge(identity.name, "identity")
              : createElement(this.document, "span", {
                  className: "devspace-badge",
                  text: "Default",
                }),
          ],
        }),
      ],
    });
    row.querySelector(".devspace-tab-main").addEventListener("click", () => {
      this.window.gBrowser.selectedTab = tab;
      this.#closeModal();
    });
    const actions = createElement(this.document, "div", {
      className: "devspace-tab-actions",
    });
    const pin = createElement(this.document, "button", {
      className: "devspace-button devspace-button-small",
      attributes: { type: "button" },
      text: tab.pinned ? "Unpin" : "Pin",
    });
    pin.addEventListener("click", () => {
      if (tab.pinned) {
        this.window.gBrowser.unpinTab(tab);
      } else {
        this.window.gBrowser.pinTab(tab);
      }
      this.#renderTabManagerList();
    });
    const unload = createElement(this.document, "button", {
      className: "devspace-button devspace-button-small",
      attributes: { type: "button" },
      text: "Unload",
      title: this.#canUnloadTab(tab)
        ? "Release this tab's page from memory. It can be reloaded."
        : "Unloading is unavailable for the selected tab or this build.",
    });
    unload.disabled = !this.#canUnloadTab(tab);
    unload.addEventListener("click", () => this.#unloadTab(tab));
    const park = createElement(this.document, "button", {
      className: "devspace-button devspace-button-small",
      attributes: { type: "button" },
      text: "Park",
      title: "Close the tab and keep a restorable entry.",
    });
    park.addEventListener("click", () => this.#parkTab(tab));
    const closeButton = createElement(this.document, "button", {
      className: "devspace-icon-button devspace-icon-danger",
      attributes: { type: "button", "aria-label": "Close tab" },
      children: [zenIcon(this.document, "close", "devspace-icon")],
    });
    closeButton.addEventListener("click", () => {
      this.window.gBrowser.removeTab(tab);
      this.#renderTabManagerList();
    });
    actions.append(pin, unload, park, closeButton);
    row.append(actions);
    return row;
  }

  #managedInactiveTabs() {
    const state = this.#tabManagerState;
    return Array.from(this.window.gBrowser.tabs).filter(tab => {
      if (tab.closing || tab === this.window.gBrowser.selectedTab) {
        return false;
      }
      const project = this.#tabProject(tab);
      if (!project || (state?.projectId && project.id !== state.projectId)) {
        return false;
      }
      return true;
    });
  }

  async #bulkUnloadInactive() {
    const tabs = this.#managedInactiveTabs().filter(tab =>
      this.#canUnloadTab(tab)
    );
    if (!tabs.length) {
      this.#toast(
        "There are no unloadable inactive tabs in this project.",
        "error"
      );
      return;
    }
    const confirmed = await this.#confirm({
      title: `Unload ${tabs.length} inactive tab${tabs.length === 1 ? "" : "s"}?`,
      body: "Gecko will release each page's active document. Reload any tab with unsaved work before relying on it. The tabs themselves remain open and restorable.",
      confirmLabel: "Unload tabs",
    });
    if (!confirmed) {
      return;
    }
    try {
      if (typeof this.window.gBrowser.explicitUnloadTabs === "function") {
        await this.window.gBrowser.explicitUnloadTabs(tabs);
      } else {
        for (const tab of tabs) {
          if (typeof this.window.gBrowser.discardBrowser === "function") {
            this.window.gBrowser.discardBrowser(tab.linkedBrowser);
          } else {
            tab.linkedBrowser.discardBrowser();
          }
        }
      }
    } catch (error) {
      console.error("DEVSPACE: bulk unload failed", error);
    }
    this.#toast(
      `Unloaded ${tabs.length} inactive tab${tabs.length === 1 ? "" : "s"}`
    );
    this.#renderTabManagerList();
  }

  async #bulkCloseInactive() {
    const tabs = this.#managedInactiveTabs().filter(
      tab => !tab.pinned && !tab.hasAttribute("zen-essential")
    );
    if (!tabs.length) {
      this.#toast(
        "There are no closeable inactive tabs in this project.",
        "error"
      );
      return;
    }
    const confirmed = await this.#confirm({
      title: `Close ${tabs.length} inactive tab${tabs.length === 1 ? "" : "s"}?`,
      body: "This closes the tabs and relies on Firefox's recently closed tabs list for recovery. Unsaved form state may be lost.",
      confirmLabel: "Close tabs",
      danger: true,
    });
    if (!confirmed) {
      return;
    }
    for (const tab of tabs) {
      this.window.gBrowser.removeTab(tab, { animate: false });
    }
    this.#toast(
      `Closed ${tabs.length} inactive tab${tabs.length === 1 ? "" : "s"}`
    );
    this.#renderTabManagerList();
  }

  #canUnloadTab(tab) {
    if (
      !tab ||
      tab.closing ||
      tab.hasAttribute("pending") ||
      tab === this.window.gBrowser.selectedTab
    ) {
      return false;
    }
    return (
      typeof this.window.gBrowser.explicitUnloadTabs === "function" ||
      typeof this.window.gBrowser.discardBrowser === "function" ||
      typeof tab.linkedBrowser?.discardBrowser === "function"
    );
  }

  async #unloadTab(tab) {
    if (!this.#canUnloadTab(tab)) {
      this.#toast("This tab cannot be unloaded right now.", "error");
      return;
    }
    if (this.#store.getSettings().confirmUnload) {
      const confirmed = await this.#confirm({
        title: "Unload this tab?",
        body: "The page will release its active document. Reload it before continuing if it contains unsaved work. The tab and its history remain in the browser.",
        confirmLabel: "Unload tab",
      });
      if (!confirmed) {
        return;
      }
    }
    try {
      if (typeof this.window.gBrowser.explicitUnloadTabs === "function") {
        await this.window.gBrowser.explicitUnloadTabs([tab]);
      } else if (typeof this.window.gBrowser.discardBrowser === "function") {
        this.window.gBrowser.discardBrowser(tab.linkedBrowser);
      } else {
        tab.linkedBrowser.discardBrowser();
      }
      if (!(await this.#waitForTabUnload(tab))) {
        throw new Error("The tab did not enter the unloaded state.");
      }
      this.#toast("Tab unloaded");
    } catch (error) {
      console.error("DEVSPACE: failed to unload tab", error);
      this.#toast("The browser could not unload this tab.", "error");
    }
    this.#renderTabManagerList();
  }

  async #waitForTabUnload(tab, timeout = 2500) {
    const started = Date.now();
    while (Date.now() - started < timeout) {
      if (tab.closing || tab.hasAttribute("pending")) {
        return true;
      }
      await new Promise(resolve => this.window.setTimeout(resolve, 50));
    }
    return false;
  }

  async #parkTab(tab) {
    const project = this.#tabProject(tab);
    if (!project) {
      this.#toast("Only tabs in a DEVSPACE project can be parked.", "error");
      return;
    }
    const uri = tabURI(tab);
    if (!sanitizeSnapshotUrl(uri)) {
      this.#toast("Only http:// and https:// tabs can be parked.", "error");
      return;
    }
    const confirmed = await this.#confirm({
      title: "Park this tab?",
      body: "Parking closes the tab but keeps its URL. Unsaved form state may be lost.",
      confirmLabel: "Park tab",
      danger: true,
    });
    if (!confirmed) {
      return;
    }
    try {
      this.#store.parkTab(project.id, {
        url: uri,
        title: tabLabel(tab),
        pinned: !!tab.pinned,
        userContextId: tabContainerId(tab),
      });
      this.window.gBrowser.removeTab(tab, { animate: false });
      this.#toast("Tab parked");
      this.#renderTabManagerList();
    } catch (error) {
      this.#toast(error.message, "error");
    }
  }

  async #restoreParkedTab(item) {
    const project = this.#store.getProject(item.projectId);
    if (!project) {
      this.#toast("That project no longer exists.", "error");
      return;
    }
    if (this.#currentProject()?.id !== project.id) {
      await this.switchProject(project.id);
    }
    if (this.#currentProject()?.id !== project.id) {
      this.#toast(
        "The parked tab’s project is not linked to a workspace.",
        "error"
      );
      return;
    }
    const url = sanitizeSnapshotUrl(item.url);
    if (!url) {
      this.#toast("The parked tab URL is no longer safe to restore.", "error");
      return;
    }
    let userContextId = item.userContextId || 0;
    let missingIdentity = false;
    if (userContextId && !this.#containerExists(userContextId)) {
      userContextId = 0;
      missingIdentity = true;
    }
    try {
      this.#openTab(url, {
        userContextId,
        pinned: item.pinned,
        inBackground: false,
      });
      this.#store.removeParkedTab(item.id);
      this.#closeModal();
      this.#toast(
        missingIdentity
          ? "Parked tab restored with the default identity"
          : "Parked tab restored"
      );
    } catch (error) {
      console.error("DEVSPACE: failed to restore a parked tab", error);
      this.#toast("The browser could not restore this parked tab.", "error");
    }
  }

  async #restoreAllParkedTabs(projectId) {
    const parked = this.#store.getParkedTabs(projectId);
    if (!parked.length) {
      return;
    }
    const byProject = new Map();
    for (const item of parked) {
      const list = byProject.get(item.projectId) ?? [];
      list.push(item);
      byProject.set(item.projectId, list);
    }
    let restored = 0;
    let failed = 0;
    for (const [itemProjectId, items] of byProject) {
      const project = this.#store.getProject(itemProjectId);
      if (!project) {
        failed += items.length;
        continue;
      }
      if (this.#currentProject()?.id !== project.id) {
        await this.switchProject(project.id);
      }
      if (this.#currentProject()?.id !== project.id) {
        failed += items.length;
        continue;
      }
      for (const item of items) {
        const url = sanitizeSnapshotUrl(item.url);
        if (!url) {
          failed++;
          continue;
        }
        let userContextId = item.userContextId || 0;
        if (userContextId && !this.#containerExists(userContextId)) {
          userContextId = 0;
        }
        try {
          this.#openTab(url, {
            userContextId,
            pinned: item.pinned,
            inBackground: true,
          });
          this.#store.removeParkedTab(item.id);
          restored++;
        } catch (error) {
          console.error("DEVSPACE: failed to restore a parked tab", error);
          failed++;
        }
      }
    }
    this.#renderTabManagerList();
    this.#renderChrome();
    this.#toast(
      failed
        ? `Restored ${restored} parked tab${restored === 1 ? "" : "s"}; ${failed} could not be reopened`
        : `Restored ${restored} parked tab${restored === 1 ? "" : "s"}`
    );
  }

  async #closeDuplicateGroup(group) {
    const keeper = group.find(entry => entry.tab.pinned) ?? group[0];
    const closable = group.filter(
      entry => entry !== keeper && !entry.tab.pinned
    );
    if (!closable.length) {
      this.#toast("No unpinned duplicate tabs can be closed.", "error");
      return;
    }
    const confirmed = await this.#confirm({
      title: "Close duplicate tabs?",
      body: `Keep “${tabLabel(keeper.tab)}” and close ${closable.length} duplicate${closable.length === 1 ? "" : "s"}? Pinned duplicates are left open.`,
      confirmLabel: "Close duplicates",
    });
    if (!confirmed) {
      return;
    }
    for (const entry of closable) {
      this.window.gBrowser.removeTab(entry.tab, { animate: false });
    }
    this.#renderTabManagerList();
  }

  async #measureMemory() {
    if (!this.#tabManagerState) {
      return;
    }
    if (typeof ChromeUtils.requestPerformanceMetrics !== "function") {
      this.#toast("Memory metrics are not exposed by this build.", "error");
      return;
    }
    this.#tabManagerState.measuring = true;
    this.#tabManagerState.memory = null;
    this.#renderMemorySummary();
    try {
      const metrics = await ChromeUtils.requestPerformanceMetrics();
      const topLevel = metrics.filter(
        metric => metric.isTopLevel && Number.isFinite(metric.memory)
      );
      this.#tabManagerState.memory = {
        bytes: topLevel.reduce((sum, metric) => sum + metric.memory, 0),
        processes: topLevel.length,
        measuredAt: new Date(),
      };
    } catch (error) {
      console.error("DEVSPACE: memory measurement failed", error);
      this.#tabManagerState.memory = { unavailable: true };
    }
    this.#tabManagerState.measuring = false;
    this.#renderMemorySummary();
  }

  #renderMemorySummary() {
    const summary = this.#overlayRoot?.querySelector("#devspace-tab-summary");
    if (!summary || !this.#tabManagerState) {
      return;
    }
    const state = this.#tabManagerState;
    const memory = state.memory;
    let memoryText = "Memory not measured";
    if (state.measuring) {
      memoryText = "Measuring content processes…";
    } else if (memory?.unavailable) {
      memoryText = "Memory metrics unavailable";
    } else if (memory) {
      memoryText = `Sampled content memory ${formatBytes(memory.bytes)} across ${memory.processes} processes`;
    }
    const memoryElement = createElement(this.document, "span", {
      className: "devspace-memory-summary",
      text: memoryText,
    });
    summary.querySelector(".devspace-memory-summary")?.remove();
    summary.append(memoryElement);
  }
}
