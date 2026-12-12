/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

import { getDevSpaceStore } from "resource:///modules/zen/devspace/DevSpaceStore.sys.mjs";

const ACTOR_NAME = "DevSpaceAgent";
const ACTOR_PARENT_URI =
  "resource:///modules/zen/devspace/ai/DevSpaceAgentParent.sys.mjs";
const ACTOR_CHILD_URI =
  "resource:///modules/zen/devspace/ai/DevSpaceAgentChild.sys.mjs";
let actorRegistered = false;

function systemPrincipal() {
  return Services.scriptSecurityManager.getSystemPrincipal();
}

function normalizeUrl(value) {
  const url = new URL(String(value));
  if (url.protocol === "about:" && url.href === "about:blank") {
    return url.href;
  }
  if (url.protocol !== "http:" && url.protocol !== "https:") {
    throw new Error("The agent can only open HTTP and HTTPS URLs.");
  }
  return url.href;
}

export class DevSpaceAIBridge {
  #window;
  #host;
  #store = getDevSpaceStore();
  #taskTabId = null;

  static ensureActorRegistered() {
    if (actorRegistered) {
      return;
    }
    try {
      ChromeUtils.registerWindowActor(ACTOR_NAME, {
        parent: { esModuleURI: ACTOR_PARENT_URI },
        child: { esModuleURI: ACTOR_CHILD_URI, events: {} },
        allFrames: false,
        includeChrome: false,
        safeForUntrustedWebProcess: true,
      });
      actorRegistered = true;
    } catch (error) {
      if (!String(error).includes("already registered")) {
        throw error;
      }
      actorRegistered = true;
    }
  }

  constructor(window, host) {
    this.#window = window;
    this.#host = host;
    DevSpaceAIBridge.ensureActorRegistered();
  }

  setTaskTab(tabId) {
    this.#taskTabId =
      tabId === null || tabId === undefined ? null : String(tabId);
  }

  get taskTabId() {
    return this.#taskTabId;
  }

  #tabId(tab) {
    const id = tab?.linkedBrowser?.browsingContext?.id;
    return id === undefined ? "" : String(id);
  }

  #findTab(tabId) {
    const wanted = String(tabId);
    for (const tab of this.#window.gBrowser.tabs) {
      if (!tab.closing && this.#tabId(tab) === wanted) {
        return tab;
      }
    }
    return null;
  }

  #targetTab() {
    if (this.#taskTabId) {
      const tab = this.#findTab(this.#taskTabId);
      if (tab) {
        return tab;
      }
    }
    const selected = this.#window.gBrowser.selectedTab;
    if (!selected) {
      throw new Error("There is no active browser tab.");
    }
    return selected;
  }

  #actor(tab = this.#targetTab()) {
    const context = tab?.linkedBrowser?.browsingContext;
    const global = context?.currentWindowGlobal;
    if (!global) {
      throw new Error("This tab does not have a controllable page yet.");
    }
    const actor = global.getActor(ACTOR_NAME);
    if (!actor) {
      throw new Error("This page cannot be controlled by the agent.");
    }
    return actor;
  }

  async #query(tab, name, data, attempts = 4) {
    let lastError;
    for (let attempt = 0; attempt < attempts; attempt++) {
      try {
        return await this.#actor(tab).sendQuery(name, data);
      } catch (error) {
        lastError = error;
        if (!/destroyed|not available|no longer|not yet/i.test(String(error))) {
          throw error;
        }
        await new Promise(resolve =>
          this.#window.setTimeout(resolve, 250 + attempt * 250)
        );
        await this.#waitForLoad(tab.linkedBrowser, 5000);
      }
    }
    throw lastError;
  }

  async #waitForLoad(browser, timeout = 20000) {
    if (!browser?.webProgress?.isLoadingDocument) {
      return;
    }
    await new Promise(resolve => {
      let settled = false;
      const finish = () => {
        if (settled) {
          return;
        }
        settled = true;
        this.#window.clearTimeout(timer);
        browser.removeEventListener("load", finish);
        resolve();
      };
      const timer = this.#window.setTimeout(finish, timeout);
      browser.addEventListener("load", finish, { once: true });
    });
  }

  async #settle(browser, delay = 220) {
    await new Promise(resolve => this.#window.setTimeout(resolve, delay));
    if (browser?.webProgress?.isLoadingDocument) {
      await this.#waitForLoad(browser, 15000);
    }
  }

  #pageResult(tab, extra = {}) {
    const browser = tab.linkedBrowser;
    return {
      tabId: this.#tabId(tab),
      url: browser?.currentURI?.spec || "",
      title: browser?.contentTitle || "",
      ...extra,
    };
  }

  async snapshot(params = {}) {
    const tab = this.#targetTab();
    const result = await this.#query(tab, "DevSpace:Snapshot", {
      maxElements: params.maxElements,
    });
    return { ...result, tabId: this.#tabId(tab) };
  }

  async pageInfo() {
    const tab = this.#targetTab();
    const result = await this.#query(tab, "DevSpace:PageInfo");
    return { ...result, tabId: this.#tabId(tab) };
  }

  async describe({ ref }) {
    const tab = this.#targetTab();
    return this.#query(tab, "DevSpace:Describe", { ref });
  }

  async click({ ref }) {
    const tab = this.#targetTab();
    const result = await this.#query(tab, "DevSpace:Click", { ref });
    await this.#settle(tab.linkedBrowser);
    this.#adoptTab(tab);
    return this.#pageResult(tab, { action: result });
  }

  async type({ ref, text, submit = false }) {
    const tab = this.#targetTab();
    const result = await this.#query(tab, "DevSpace:Type", {
      ref,
      text,
      submit,
    });
    if (submit) {
      await this.#settle(tab.linkedBrowser);
      this.#adoptTab(tab);
    }
    return this.#pageResult(tab, { action: result });
  }

  async select({ ref, value }) {
    const tab = this.#targetTab();
    const result = await this.#query(tab, "DevSpace:Select", {
      ref,
      value,
    });
    return this.#pageResult(tab, { action: result });
  }

  async scroll({ direction = "down", ref = "" } = {}) {
    const tab = this.#targetTab();
    const result = await this.#query(tab, "DevSpace:Scroll", {
      direction,
      ref,
    });
    return this.#pageResult(tab, { action: result });
  }

  #adoptTab(tab) {
    if (!tab.hasAttribute("zen-empty-tab")) {
      return;
    }
    tab.removeAttribute("zen-empty-tab");
    this.#window.document
      .getElementById("navigator-toolbox")
      ?.removeAttribute("zen-has-empty-tab");
    const applyLabel = () => {
      if (this.#window.closed || tab.closing || !tab.linkedBrowser) {
        return;
      }
      let title = tab.linkedBrowser.contentTitle;
      if (!title) {
        try {
          title = new URL(tab.linkedBrowser.currentURI.spec).host;
        } catch {
          title = "";
        }
      }
      if (title) {
        tab.setAttribute("label", title);
      }
    };
    applyLabel();
    this.#window.setTimeout(applyLabel, 500);
  }

  async navigate({ url }) {
    const tab = this.#targetTab();
    const target = normalizeUrl(url);
    await tab.linkedBrowser.loadURI(Services.io.newURI(target), {
      triggeringPrincipal: systemPrincipal(),
    });
    await this.#waitForLoad(tab.linkedBrowser);
    this.#adoptTab(tab);
    return this.#pageResult(tab);
  }

  async back() {
    const tab = this.#targetTab();
    tab.linkedBrowser.goBack();
    await this.#waitForLoad(tab.linkedBrowser);
    return this.#pageResult(tab);
  }

  async forward() {
    const tab = this.#targetTab();
    tab.linkedBrowser.goForward();
    await this.#waitForLoad(tab.linkedBrowser);
    return this.#pageResult(tab);
  }

  async reload() {
    const tab = this.#targetTab();
    tab.linkedBrowser.reload();
    await this.#waitForLoad(tab.linkedBrowser);
    return this.#pageResult(tab);
  }

  async tabs() {
    const active = this.#window.gBrowser.selectedTab;
    const taskTab = this.#taskTabId ? this.#findTab(this.#taskTabId) : null;
    return {
      activeTabId: this.#tabId(active),
      taskTabId: taskTab ? this.#tabId(taskTab) : null,
      tabs: Array.from(this.#window.gBrowser.tabs)
        .filter(tab => !tab.closing)
        .map(tab => ({
          id: this.#tabId(tab),
          title: tab.label || "",
          url: tab.linkedBrowser?.currentURI?.spec || "",
          active: tab === active,
          pinned: !!tab.pinned,
          loading: !!tab.linkedBrowser?.webProgress?.isLoadingDocument,
          containerId: Number(tab.getAttribute("usercontextid")) || 0,
          workspaceId: tab.getAttribute("zen-workspace-id") || "",
        })),
    };
  }

  async tabOpen({ url = "about:blank" }) {
    const target = normalizeUrl(url);
    const tab = this.#window.gBrowser.addTab(target, {
      triggeringPrincipal: systemPrincipal(),
      inBackground: false,
      relatedToCurrent: true,
      skipAnimation: true,
    });
    this.#window.gBrowser.selectedTab = tab;
    await this.#waitForLoad(tab.linkedBrowser);
    return this.#pageResult(tab);
  }

  async tabSwitch({ tabId }) {
    const tab = this.#findTab(tabId);
    if (!tab) {
      throw new Error("That browser tab no longer exists.");
    }
    this.#window.gBrowser.selectedTab = tab;
    tab.linkedBrowser.focus();
    return this.#pageResult(tab);
  }

  async tabClose({ tabId }) {
    const tab = this.#findTab(tabId);
    if (!tab) {
      throw new Error("That browser tab no longer exists.");
    }
    const wasTaskTab = this.#tabId(tab) === this.#taskTabId;
    this.#window.gBrowser.removeTab(tab, { animate: false });
    if (wasTaskTab) {
      this.#taskTabId = null;
    }
    const selected = this.#window.gBrowser.selectedTab;
    return selected ? this.#pageResult(selected) : { closed: true };
  }

  async screenshot() {
    const tab = this.#targetTab();
    const browser = tab.linkedBrowser;
    const global = browser?.browsingContext?.currentWindowGlobal;
    if (!global) {
      throw new Error("This tab does not have a page to capture.");
    }
    browser.getBoundingClientRect();
    const width = Math.max(1, browser.clientWidth || 1280);
    const height = Math.max(1, browser.clientHeight || 800);
    const bitmap = await global.drawSnapshot(
      new DOMRect(0, 0, width, height),
      1,
      "rgb(255, 255, 255)",
      { resetScrollPosition: false }
    );
    if (!bitmap) {
      throw new Error("The page could not be captured.");
    }
    const canvas = this.#window.document.createElementNS(
      "http://www.w3.org/1999/xhtml",
      "html:canvas"
    );
    canvas.width = bitmap.width;
    canvas.height = bitmap.height;
    const context = canvas.getContext("2d");
    context.drawImage(bitmap, 0, 0);
    bitmap.close();
    const dataUrl = canvas.toDataURL("image/png");
    return {
      mimeType: "image/png",
      data: dataUrl.slice(dataUrl.indexOf(",") + 1),
      width: canvas.width,
      height: canvas.height,
      url: browser.currentURI?.spec || "",
      title: browser.contentTitle || "",
    };
  }

  projects() {
    return {
      activeProjectId: this.#store.getActiveProject()?.id ?? null,
      projects: this.#store.getProjects().map(project => ({
        id: project.id,
        name: project.name,
        description: project.description || "",
        workspaceId: project.workspaceId || "",
        resourceCount: project.resources?.length ?? 0,
      })),
    };
  }

  resources({ projectId = null } = {}) {
    const project = projectId
      ? this.#store.getProject(projectId)
      : this.#store.getActiveProject();
    if (!project) {
      throw new Error("That project no longer exists.");
    }
    return {
      project: { id: project.id, name: project.name },
      resources: (project.resources || []).map(resource => ({
        id: resource.id,
        title: resource.title,
        url: resource.url,
        category: resource.category,
        identityId: resource.identityId || null,
        pinned: !!resource.pinned,
      })),
    };
  }

  async openResource({ projectId, resourceId, identityId = undefined }) {
    await this.#host.openResource(projectId, resourceId, identityId);
    const tab = this.#window.gBrowser.selectedTab;
    await this.#waitForLoad(tab.linkedBrowser);
    return this.#pageResult(tab, { opened: true });
  }

  saveSnapshot({ projectId = null } = {}) {
    const project = projectId ? this.#store.getProject(projectId) : null;
    const snapshot = this.#host.saveProjectSnapshot(project, "ai");
    if (!snapshot) {
      throw new Error("There were no project tabs to snapshot.");
    }
    return {
      id: snapshot.id,
      projectId: snapshot.projectId,
      tabCount: snapshot.tabs?.length ?? 0,
      createdAt: snapshot.createdAt,
    };
  }

  async handle(method, params = {}) {
    switch (method) {
      case "snapshot":
        return this.snapshot(params);
      case "pageInfo":
        return this.pageInfo();
      case "describe":
        return this.describe(params);
      case "screenshot":
        return this.screenshot();
      case "tabs":
        return this.tabs();
      case "click":
        return this.click(params);
      case "type":
        return this.type(params);
      case "select":
        return this.select(params);
      case "scroll":
        return this.scroll(params);
      case "navigate":
        return this.navigate(params);
      case "back":
        return this.back();
      case "forward":
        return this.forward();
      case "reload":
        return this.reload();
      case "tabOpen":
        return this.tabOpen(params);
      case "tabSwitch":
        return this.tabSwitch(params);
      case "tabClose":
        return this.tabClose(params);
      case "projects":
        return this.projects();
      case "resources":
        return this.resources(params);
      case "openResource":
        return this.openResource(params);
      case "saveSnapshot":
        return this.saveSnapshot(params);
      default:
        throw new Error(`Unknown browser bridge method: ${method}`);
    }
  }
}
