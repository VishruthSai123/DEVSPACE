/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

import { getDevSpaceStore } from "resource:///modules/zen/devspace/DevSpaceStore.sys.mjs";
import { Downloads } from "resource://gre/modules/Downloads.sys.mjs";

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
      throw new Error(
        "The task tab was closed. Start a new task or reopen the tab."
      );
    }
    const selected = this.#window.gBrowser.selectedTab;
    if (!selected) {
      throw new Error("There is no active browser tab.");
    }
    return selected;
  }

  #setTaskTab(tab) {
    this.#taskTabId = tab ? this.#tabId(tab) || null : null;
  }

  #syncTaskTab(tab) {
    if (!this.#taskTabId) {
      return;
    }
    const id = this.#tabId(tab);
    if (id) {
      this.#taskTabId = id;
    }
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
    this.#syncTaskTab(tab);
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
    this.#syncTaskTab(tab);
    return { ...result, tabId: this.#tabId(tab) };
  }

  async pageInfo() {
    const tab = this.#targetTab();
    const result = await this.#query(tab, "DevSpace:PageInfo");
    this.#syncTaskTab(tab);
    return { ...result, tabId: this.#tabId(tab) };
  }

  async describe({ ref }) {
    const tab = this.#targetTab();
    return this.#query(tab, "DevSpace:Describe", { ref });
  }

  async click({ ref = "", x, y } = {}) {
    const tab = this.#targetTab();
    const result = await this.#query(tab, "DevSpace:Click", {
      ref,
      x,
      y,
    });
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

  async hover({ ref = "", x, y } = {}) {
    const tab = this.#targetTab();
    const result = await this.#query(tab, "DevSpace:Hover", {
      ref,
      x,
      y,
    });
    await this.#settle(tab.linkedBrowser, 120);
    return this.#pageResult(tab, { action: result });
  }

  async drag({ fromRef = "", toRef = "", fromX, fromY, toX, toY } = {}) {
    const tab = this.#targetTab();
    const result = await this.#query(tab, "DevSpace:Drag", {
      fromRef,
      toRef,
      fromX,
      fromY,
      toX,
      toY,
    });
    await this.#settle(tab.linkedBrowser, 180);
    return this.#pageResult(tab, { action: result });
  }

  async key({ ref = "", key = "Enter", modifiers = {} } = {}) {
    const tab = this.#targetTab();
    const result = await this.#query(tab, "DevSpace:Key", {
      ref,
      key,
      modifiers,
    });
    await this.#settle(tab.linkedBrowser, 180);
    this.#adoptTab(tab);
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
    await this.#settle(tab.linkedBrowser, 400);
    this.#adoptTab(tab);
    return this.#pageResult(tab);
  }

  async back() {
    const tab = this.#targetTab();
    tab.linkedBrowser.goBack();
    await this.#settle(tab.linkedBrowser, 250);
    return this.#pageResult(tab);
  }

  async forward() {
    const tab = this.#targetTab();
    tab.linkedBrowser.goForward();
    await this.#settle(tab.linkedBrowser, 250);
    return this.#pageResult(tab);
  }

  async reload() {
    const tab = this.#targetTab();
    tab.linkedBrowser.reload();
    await this.#settle(tab.linkedBrowser, 250);
    return this.#pageResult(tab);
  }

  async tabs() {
    const active = this.#window.gBrowser.selectedTab;
    const taskTab = this.#taskTabId ? this.#findTab(this.#taskTabId) : null;
    const scopeTab = taskTab || active;
    const containerId = Number(scopeTab?.getAttribute("usercontextid")) || 0;
    const workspaceId = scopeTab?.getAttribute("zen-workspace-id") || "";
    const allTabs = Array.from(this.#window.gBrowser.tabs).filter(
      tab => !tab.closing
    );
    const visible = allTabs.filter(tab => {
      if (tab === scopeTab) {
        return true;
      }
      const tabContainer = Number(tab.getAttribute("usercontextid")) || 0;
      if (tabContainer !== containerId) {
        return false;
      }
      if (!workspaceId) {
        return true;
      }
      return (tab.getAttribute("zen-workspace-id") || "") === workspaceId;
    });
    return {
      activeTabId: this.#tabId(active),
      taskTabId: taskTab ? this.#tabId(taskTab) : null,
      scope: { containerId, workspaceId },
      hiddenCount: allTabs.length - visible.length,
      tabs: visible.map(tab => ({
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
    const current = this.#taskTabId
      ? this.#findTab(this.#taskTabId)
      : this.#window.gBrowser.selectedTab;
    const tab = this.#window.gBrowser.addTab(target, {
      triggeringPrincipal: systemPrincipal(),
      inBackground: false,
      relatedToCurrent: true,
      userContextId: Number(current?.getAttribute("usercontextid")) || 0,
      skipAnimation: true,
    });
    this.#window.gBrowser.selectedTab = tab;
    this.#setTaskTab(tab);
    this.#adoptTab(tab);
    await this.#settle(tab.linkedBrowser, 400);
    return this.#pageResult(tab);
  }

  async tabSwitch({ tabId }) {
    const tab = this.#findTab(tabId);
    if (!tab) {
      throw new Error("That browser tab no longer exists.");
    }
    const taskTab = this.#taskTabId ? this.#findTab(this.#taskTabId) : null;
    if (taskTab) {
      const taskContainer = Number(taskTab.getAttribute("usercontextid")) || 0;
      const tabContainer = Number(tab.getAttribute("usercontextid")) || 0;
      if (taskContainer !== tabContainer) {
        throw new Error(
          "The agent cannot switch to a tab in another identity container."
        );
      }
      const taskWorkspace = taskTab.getAttribute("zen-workspace-id") || "";
      const tabWorkspace = tab.getAttribute("zen-workspace-id") || "";
      if (taskWorkspace && tabWorkspace && taskWorkspace !== tabWorkspace) {
        throw new Error(
          "The agent cannot switch to a tab in another workspace."
        );
      }
    }
    this.#window.gBrowser.selectedTab = tab;
    tab.linkedBrowser.focus();
    this.#setTaskTab(tab);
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

  #redactSensitiveAreas(
    context,
    rects,
    originX,
    originY,
    canvasWidth,
    canvasHeight
  ) {
    let redacted = 0;
    const seen = new Set();
    for (const rect of rects) {
      const left = Math.max(0, Math.round(Number(rect.x) - originX));
      const top = Math.max(0, Math.round(Number(rect.y) - originY));
      const right = Math.min(
        canvasWidth,
        Math.round(Number(rect.x) + Number(rect.width) - originX)
      );
      const bottom = Math.min(
        canvasHeight,
        Math.round(Number(rect.y) + Number(rect.height) - originY)
      );
      const width = right - left;
      const height = bottom - top;
      if (width < 1 || height < 1) {
        continue;
      }
      const key = `${left},${top},${width},${height}`;
      if (seen.has(key)) {
        continue;
      }
      seen.add(key);
      redacted += 1;
      context.save();
      context.beginPath();
      const inset = 0.5;
      const radius = Math.max(
        0,
        Math.min(6, (width - inset * 2) / 2, (height - inset * 2) / 2)
      );
      context.roundRect(
        left + inset,
        top + inset,
        Math.max(0, width - inset * 2),
        Math.max(0, height - inset * 2),
        radius
      );
      context.fillStyle = "#111827";
      context.fill();
      context.strokeStyle = "rgba(255, 255, 255, 0.45)";
      context.lineWidth = 1;
      context.stroke();
      if (width >= 76 && height >= 20) {
        context.fillStyle = "rgba(255, 255, 255, 0.86)";
        context.font =
          '600 11px system-ui, -apple-system, "Segoe UI", sans-serif';
        context.textAlign = "center";
        context.textBaseline = "middle";
        context.fillText("REDACTED", left + width / 2, top + height / 2 + 0.5);
      }
      context.restore();
    }
    return redacted;
  }

  async screenshot({ fullPage = false, ref = "" } = {}) {
    const tab = this.#targetTab();
    const browser = tab.linkedBrowser;
    const global = browser?.browsingContext?.currentWindowGlobal;
    if (!global) {
      throw new Error("This tab does not have a page to capture.");
    }
    await this.#query(tab, "DevSpace:ClearHighlight", undefined, 1).catch(
      () => {}
    );
    const sensitiveInfo = await this.#query(tab, "DevSpace:SensitiveRects");
    const sensitiveRects = Array.isArray(sensitiveInfo?.rects)
      ? sensitiveInfo.rects
      : [];
    browser.getBoundingClientRect();
    let mode = "viewport";
    let width = Math.max(1, browser.clientWidth || 1280);
    let height = Math.max(1, browser.clientHeight || 800);
    let rect = new DOMRect(0, 0, width, height);
    let pageHeight = height;
    let originX = 0;
    let originY = 0;
    const scrollX = Number(sensitiveInfo?.scrollX) || 0;
    const scrollY = Number(sensitiveInfo?.scrollY) || 0;
    if (ref) {
      const box = await this.#query(tab, "DevSpace:Rect", { ref });
      width = Math.max(1, Math.min(4000, Math.round(box.width)));
      height = Math.max(1, Math.min(4000, Math.round(box.height)));
      rect = new DOMRect(Math.round(box.x), Math.round(box.y), width, height);
      originX = box.x - scrollX;
      originY = box.y - scrollY;
      mode = "element";
    } else if (fullPage) {
      const info = await this.#query(tab, "DevSpace:PageInfo");
      pageHeight = Math.max(1, Math.round(info.height || height));
      width = Math.max(1, Math.min(1280, Math.round(info.width || width)));
      height = Math.max(1, Math.min(6000, pageHeight));
      originX = -scrollX;
      originY = -scrollY;
      mode = "full_page";
    }
    const canvas = this.#window.document.createElementNS(
      "http://www.w3.org/1999/xhtml",
      "html:canvas"
    );
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext("2d");
    if (mode === "full_page") {
      for (let top = 0; top < height; top += 1024) {
        for (let left = 0; left < width; left += 1024) {
          const tileWidth = Math.min(1024, width - left);
          const tileHeight = Math.min(1024, height - top);
          const bitmap = await global.drawSnapshot(
            new DOMRect(left, top, tileWidth, tileHeight),
            1,
            "rgb(255, 255, 255)"
          );
          if (!bitmap) {
            throw new Error("The page could not be captured.");
          }
          context.drawImage(bitmap, left, top);
          bitmap.close();
        }
      }
    } else {
      const bitmap = await global.drawSnapshot(
        rect,
        1,
        "rgb(255, 255, 255)",
        mode === "viewport"
          ? { drawView: true }
          : { resetScrollPosition: false }
      );
      if (!bitmap) {
        throw new Error("The page could not be captured.");
      }
      context.drawImage(bitmap, 0, 0);
      bitmap.close();
    }
    const redactedFields = this.#redactSensitiveAreas(
      context,
      sensitiveRects,
      originX,
      originY,
      canvas.width,
      canvas.height
    );
    const dataUrl = canvas.toDataURL("image/png");
    return {
      mimeType: "image/png",
      data: dataUrl.slice(dataUrl.indexOf(",") + 1),
      width: canvas.width,
      height: canvas.height,
      mode,
      truncated: mode === "full_page" && pageHeight > height,
      url: browser.currentURI?.spec || "",
      title: browser.contentTitle || "",
      coordinateSpace: "viewport-css-px",
      viewport: {
        width: Math.round(Number(sensitiveInfo?.viewportWidth) || width),
        height: Math.round(Number(sensitiveInfo?.viewportHeight) || height),
      },
      privacy: {
        sensitiveFieldRedaction: true,
        detectedFields: sensitiveRects.length,
        redactedFields,
      },
    };
  }

  async clearHighlight() {
    const tab = this.#taskTabId
      ? this.#findTab(this.#taskTabId)
      : this.#window.gBrowser.selectedTab;
    if (!tab || tab.closing) {
      return { ok: true };
    }
    await this.#query(tab, "DevSpace:ClearHighlight", undefined, 1).catch(
      () => {}
    );
    return { ok: true };
  }

  #mimeFor(path) {
    const extension = String(path).split(".").pop()?.toLowerCase() || "";
    const types = {
      png: "image/png",
      jpg: "image/jpeg",
      jpeg: "image/jpeg",
      gif: "image/gif",
      webp: "image/webp",
      pdf: "application/pdf",
      txt: "text/plain",
      csv: "text/csv",
      json: "application/json",
      html: "text/html",
      zip: "application/zip",
    };
    return types[extension] || "application/octet-stream";
  }

  async upload({ ref, suggestedName = "", path = "", mimeType = "" }) {
    const tab = this.#targetTab();
    const description = await this.#query(tab, "DevSpace:Describe", { ref });
    if (description.tag !== "input" || description.type !== "file") {
      throw new Error("That element is not a file input.");
    }
    const requested = String(suggestedName || path || "").trim();
    let fileNameHint = "";
    if (requested) {
      try {
        fileNameHint = PathUtils.filename(requested);
      } catch {
        fileNameHint = "";
      }
    }
    const picker = Cc["@mozilla.org/filepicker;1"].createInstance(
      Ci.nsIFilePicker
    );
    picker.init(
      this.#window.browsingContext,
      fileNameHint
        ? `Choose a file to upload with DEVSPACE (requested: ${fileNameHint})`
        : "Choose a file to upload with DEVSPACE",
      Ci.nsIFilePicker.modeOpen
    );
    try {
      picker.appendFilter("All files", "*");
    } catch {
      // Some platforms only allow filters in save mode.
    }
    const pickerResult = await new Promise(resolve => picker.open(resolve));
    if (pickerResult !== Ci.nsIFilePicker.returnOK || !picker.file) {
      return this.#pageResult(tab, {
        canceled: true,
        action: { ok: false, canceled: true },
      });
    }
    const filePath = picker.file.path;
    const info = await IOUtils.stat(filePath).catch(() => null);
    if (!info || info.type !== "regular") {
      throw new Error("That file is not readable.");
    }
    if (info.size > 5 * 1024 * 1024) {
      throw new Error("Uploads are limited to 5 MB.");
    }
    const bytes = await IOUtils.read(filePath);
    let binary = "";
    for (let offset = 0; offset < bytes.length; offset += 0x8000) {
      binary += String.fromCharCode(...bytes.subarray(offset, offset + 0x8000));
    }
    const name = picker.file.leafName || PathUtils.filename(filePath);
    const result = await this.#query(tab, "DevSpace:Upload", {
      ref,
      name,
      mimeType: mimeType || this.#mimeFor(filePath),
      data: btoa(binary),
    });
    return this.#pageResult(tab, {
      action: result,
      selectedFile: name,
      canceled: false,
    });
  }

  async download({ url, fileName = "" }) {
    const source = normalizeUrl(url);
    const directory = await Downloads.getPreferredDownloadsDirectory();
    const parsed = new URL(source);
    const suggested =
      String(fileName || "").trim() ||
      decodeURIComponent(parsed.pathname.split("/").pop() || "") ||
      "download.bin";
    const forbidden = new Set(["<", ">", ":", '"', "/", "\\", "|", "?", "*"]);
    const safe =
      Array.from(suggested, char =>
        char.charCodeAt(0) < 32 || forbidden.has(char) ? "_" : char
      )
        .join("")
        .slice(0, 180) || "download.bin";
    let target = PathUtils.join(directory, safe);
    if (await IOUtils.exists(target)) {
      target = PathUtils.join(directory, `${Date.now()}-${safe}`);
    }
    const download = await Downloads.createDownload({ source, target });
    const list = await Downloads.getList(Downloads.PUBLIC);
    await list.add(download);
    await Promise.race([
      download.start().then(() => download.whenSucceeded()),
      new Promise((_, reject) => {
        this.#window.setTimeout(
          () => reject(new Error("The download timed out.")),
          120000
        );
      }),
    ]);
    return {
      ok: true,
      url: source,
      path: target,
      fileName: PathUtils.filename(target),
      size: download.currentBytes ?? 0,
    };
  }

  async downloads({ limit = 10 } = {}) {
    const list = await Downloads.getList(Downloads.ALL);
    const items = await list.getAll();
    const count = Math.max(1, Math.min(Number(limit) || 10, 50));
    return {
      downloads: items
        .slice(-count)
        .reverse()
        .map(item => {
          let state = "in_progress";
          if (item.succeeded) {
            state = "complete";
          } else if (item.error) {
            state = "failed";
          } else if (item.canceled) {
            state = "canceled";
          }
          return {
            fileName: item.target?.path
              ? PathUtils.filename(item.target.path)
              : "",
            path: item.target?.path || "",
            source: item.source?.url || "",
            state,
            size: item.totalBytes ?? 0,
            received: item.currentBytes ?? 0,
            startTime: item.startTime ? item.startTime.getTime() : null,
          };
        }),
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
    this.#setTaskTab(tab);
    this.#adoptTab(tab);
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
        return this.screenshot(params);
      case "clearHighlight":
        return this.clearHighlight();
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
      case "hover":
        return this.hover(params);
      case "drag":
        return this.drag(params);
      case "key":
        return this.key(params);
      case "upload":
        return this.upload(params);
      case "download":
        return this.download(params);
      case "downloads":
        return this.downloads(params);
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
