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

function hashToken(value) {
  let hash = 5381;
  const text = String(value);
  for (let index = 0; index < text.length; index++) {
    hash = ((hash << 5) + hash + text.charCodeAt(index)) >>> 0;
  }
  return hash.toString(16);
}

function citationUrl(value) {
  try {
    const url = new URL(String(value));
    url.username = "";
    url.password = "";
    url.hash = "";
    for (const key of [...url.searchParams.keys()]) {
      if (/pass|token|secret|key|auth|session|code|otp|card|cvc/i.test(key)) {
        url.searchParams.delete(key);
      }
    }
    return url.href.slice(0, 2000);
  } catch {
    return "";
  }
}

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
  #actorMs = 0;
  #settleMs = 0;
  #screenshotCache = new Map();
  #settleQuietByOrigin = new Map();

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

  async #query(tab, name, data, attempts = 4, trackActor = true) {
    let lastError;
    for (let attempt = 0; attempt < attempts; attempt++) {
      const started = Date.now();
      try {
        const result = await this.#actor(tab).sendQuery(name, data);
        if (trackActor) {
          this.#actorMs += Date.now() - started;
        }
        return result;
      } catch (error) {
        if (trackActor) {
          this.#actorMs += Date.now() - started;
        }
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
    const deadline = Date.now() + timeout;
    while (Date.now() < deadline) {
      let loading = false;
      try {
        loading = !!browser?.webProgress?.isLoadingDocument;
      } catch {
        loading = false;
      }
      if (!loading) {
        return;
      }
      await new Promise(resolve => this.#window.setTimeout(resolve, 25));
    }
  }

  async #waitForNavigation(tab, expected = "", timeout = 20000) {
    const browser = tab.linkedBrowser;
    let before = "";
    try {
      before = browser?.currentURI?.spec || "";
    } catch {
      before = "";
    }
    const deadline = Date.now() + 4000;
    while (Date.now() < deadline) {
      let loading = false;
      let uri = "";
      try {
        loading = !!browser?.webProgress?.isLoadingDocument;
        uri = browser?.currentURI?.spec || "";
      } catch {
        loading = false;
        uri = "";
      }
      if (loading) {
        break;
      }
      if (expected ? uri === expected : uri !== before) {
        break;
      }
      await new Promise(resolve => this.#window.setTimeout(resolve, 20));
    }
    await this.#waitForLoad(browser, timeout);
  }

  async #settle(tab, { timeout = 1200, quiet = 60 } = {}) {
    const started = Date.now();
    const browser = tab.linkedBrowser;
    let origin = "";
    try {
      origin = new URL(browser?.currentURI?.spec || "").origin;
    } catch {
      origin = "";
    }
    const offset = origin ? this.#settleQuietByOrigin.get(origin) || 0 : 0;
    const effectiveQuiet = Math.min(500, quiet + offset);
    const ask = async queryTimeout => {
      let timer = 0;
      try {
        return await Promise.race([
          this.#query(
            tab,
            "DevSpace:WaitSettled",
            { timeout: queryTimeout, quiet: effectiveQuiet },
            1
          ),
          new Promise((_, reject) => {
            timer = this.#window.setTimeout(
              () => reject(new Error("Settle query timed out.")),
              queryTimeout + 2500
            );
          }),
        ]);
      } finally {
        this.#window.clearTimeout(timer);
      }
    };
    let result = null;
    if (browser?.webProgress?.isLoadingDocument) {
      await this.#waitForLoad(browser, Math.max(15000, timeout + 4000));
    }
    try {
      result = await ask(timeout);
    } catch (error) {
      if (/Unknown DEVSPACE agent message/i.test(String(error))) {
        await new Promise(resolve => this.#window.setTimeout(resolve, 40));
      } else {
        await this.#waitForLoad(browser, 8000);
        try {
          result = await ask(Math.min(timeout, 800));
        } catch {
          // The document may still be changing; the next snapshot will retry.
        }
      }
    }
    if (origin && result) {
      if (result.settled === false) {
        this.#settleQuietByOrigin.set(origin, Math.min(240, offset + 40));
      } else if (offset > 0 && (Number(result.mutations) || 0) <= 2) {
        this.#settleQuietByOrigin.set(origin, Math.max(0, offset - 10));
      }
    }
    this.#settleMs += Date.now() - started;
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
      maxText: params.maxText,
      full: !!params.full,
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

  pageMeta() {
    const tab = this.#targetTab();
    return this.#pageResult(tab);
  }

  async waitFor(params = {}) {
    const tab = this.#targetTab();
    const result = await this.#query(tab, "DevSpace:WaitFor", {
      text: params.text,
      state: params.state,
      selector: params.selector,
      url: params.url,
      ref: params.ref,
      timeoutMs: params.timeoutMs,
      quiet: params.quiet,
    });
    if (result?.matched) {
      await this.#settle(tab, { timeout: 300, quiet: 50 });
      this.#adoptTab(tab);
    }
    return this.#pageResult(tab, {
      ok: !!result?.matched,
      matched: !!result?.matched,
      ...result,
    });
  }

  async describeTarget(target) {
    const tab = this.#targetTab();
    return this.#query(tab, "DevSpace:DescribeTarget", { target });
  }

  async checkTarget(target) {
    const tab = this.#targetTab();
    return this.#query(tab, "DevSpace:CheckTarget", { target });
  }

  async parallelRead({
    urls = [],
    maxChars = 1200,
    maxUrls = 4,
    concurrency = 3,
  } = {}) {
    const urlLimit = Math.max(1, Math.min(Number(maxUrls) || 4, 8));
    const workerLimit = Math.max(1, Math.min(Number(concurrency) || 3, 4));
    const list = (Array.isArray(urls) ? urls : [])
      .slice(0, urlLimit)
      .map(value => normalizeUrl(value));
    if (!list.length) {
      throw new Error("Parallel read needs one or more HTTP(S) URLs.");
    }
    const sourceTab = this.#taskTabId
      ? this.#findTab(this.#taskTabId)
      : this.#window.gBrowser.selectedTab;
    const userContextId = Number(sourceTab?.getAttribute("usercontextid")) || 0;
    const limit = Math.max(200, Math.min(Number(maxChars) || 1200, 4000));
    const results = new Array(list.length);
    let cursor = 0;
    const readOne = async url => {
      let tab = null;
      const started = Date.now();
      try {
        tab = this.#window.gBrowser.addTab(url, {
          triggeringPrincipal: systemPrincipal(),
          inBackground: true,
          relatedToCurrent: true,
          userContextId,
          skipAnimation: true,
        });
        await this.#waitForNavigation(tab, url, 45000);
        const snapshot = await this.#query(
          tab,
          "DevSpace:Snapshot",
          { maxText: Math.min(limit * 2, 6000) },
          2
        );
        const text = (snapshot.sections || [])
          .map(
            section =>
              `${section.heading ? `${section.heading}: ` : ""}${section.text || ""}`
          )
          .join("\n")
          .trim();
        return {
          ok: true,
          url: snapshot.url || url,
          title: snapshot.title || "",
          excerpt: text.slice(0, limit),
          textLength: text.length,
          durationMs: Date.now() - started,
          citation: {
            url: citationUrl(snapshot.url || url),
            title: snapshot.title || "",
            retrievedAt: new Date().toISOString(),
          },
        };
      } catch (error) {
        return {
          ok: false,
          url,
          error: String(error?.message || error).slice(0, 240),
          durationMs: Date.now() - started,
        };
      } finally {
        if (tab?.isConnected) {
          this.#window.gBrowser.removeTab(tab, { animate: false });
        }
      }
    };
    const worker = async () => {
      while (cursor < list.length) {
        const index = cursor++;
        results[index] = await readOne(list[index]);
      }
    };
    await Promise.all(
      Array.from({ length: Math.min(workerLimit, list.length) }, () => worker())
    );
    const activeTab = this.#window.gBrowser.selectedTab;
    if (activeTab?.isConnected) {
      this.#window.gBrowser.selectedTab = activeTab;
    }
    return {
      workers: results,
      scope: {
        containerId: userContextId,
        workspaceId: sourceTab?.getAttribute("zen-workspace-id") || "",
      },
    };
  }

  async batch(params = {}) {
    const tab = this.#targetTab();
    const beforeUrl = tab.linkedBrowser?.currentURI?.spec || "";
    let result;
    try {
      result = await this.#query(
        tab,
        "DevSpace:Batch",
        {
          steps: Array.isArray(params.steps) ? params.steps : [],
          approvedSensitiveIndex: params.approvedSensitiveIndex,
        },
        1
      );
    } catch (error) {
      if (/destroyed|not available|no longer|not yet/i.test(String(error))) {
        await this.#waitForLoad(tab.linkedBrowser, 10000);
        return {
          ok: false,
          steps: [],
          nextIndex: 0,
          navigationInterrupted: true,
          error:
            "The page navigated during the batch. Remaining steps were not executed; observe the new page before continuing.",
          ...this.#pageResult(tab),
        };
      }
      throw error;
    }
    if (result?.pause === "navigation") {
      await this.#awaitPossibleNavigation(tab, beforeUrl);
      await this.#settle(tab, { timeout: 1200, quiet: 60 });
      this.#adoptTab(tab);
    } else if (!result?.navigationInterrupted) {
      await this.#settle(tab, { timeout: 800, quiet: 40 });
    }
    return this.#pageResult(tab, result);
  }

  async resetTask() {
    this.#screenshotCache.clear();
    try {
      const tab = this.#targetTab();
      await this.#query(tab, "DevSpace:Reset", undefined, 1);
    } catch {
      // No controllable page yet; the next task will start fresh.
    }
    return { ok: true };
  }

  async describe({ ref }) {
    const tab = this.#targetTab();
    return this.#query(tab, "DevSpace:Describe", { ref });
  }

  async #awaitPossibleNavigation(tab, beforeUrl = "") {
    const browser = tab.linkedBrowser;
    const deadline = Date.now() + 100;
    while (Date.now() < deadline) {
      let loading = false;
      let url = beforeUrl;
      try {
        loading = !!browser?.webProgress?.isLoadingDocument;
        url = browser?.currentURI?.spec || "";
      } catch {
        break;
      }
      if (loading || (beforeUrl && url !== beforeUrl)) {
        break;
      }
      await new Promise(resolve => this.#window.setTimeout(resolve, 10));
    }
    await this.#waitForLoad(browser, 20000);
  }

  async click({ ref = "", x, y } = {}) {
    const tab = this.#targetTab();
    const beforeUrl = tab.linkedBrowser?.currentURI?.spec || "";
    const result = await this.#query(tab, "DevSpace:Click", {
      ref,
      x,
      y,
    });
    if (result?.mayNavigate) {
      await this.#awaitPossibleNavigation(tab, beforeUrl);
    }
    await this.#settle(tab, { timeout: 1000, quiet: 60 });
    this.#adoptTab(tab);
    return this.#pageResult(tab, { action: result });
  }

  async type({ ref, text, submit = false }) {
    const tab = this.#targetTab();
    const beforeUrl = tab.linkedBrowser?.currentURI?.spec || "";
    const result = await this.#query(tab, "DevSpace:Type", {
      ref,
      text,
      submit,
    });
    if (submit) {
      if (result?.mayNavigate) {
        await this.#awaitPossibleNavigation(tab, beforeUrl);
      }
      await this.#settle(tab, { timeout: 1000, quiet: 60 });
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
    await this.#settle(tab, { timeout: 500, quiet: 50 });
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
    await this.#settle(tab, { timeout: 700, quiet: 60 });
    return this.#pageResult(tab, { action: result });
  }

  async key({ ref = "", key = "Enter", modifiers = {} } = {}) {
    const tab = this.#targetTab();
    const beforeUrl = tab.linkedBrowser?.currentURI?.spec || "";
    const result = await this.#query(tab, "DevSpace:Key", {
      ref,
      key,
      modifiers,
    });
    if (result?.mayNavigate) {
      await this.#awaitPossibleNavigation(tab, beforeUrl);
    }
    await this.#settle(tab, { timeout: 800, quiet: 60 });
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
    await this.#waitForNavigation(tab, target);
    await this.#settle(tab, { timeout: 1500, quiet: 80 });
    this.#adoptTab(tab);
    return this.#pageResult(tab);
  }

  async back() {
    const tab = this.#targetTab();
    tab.linkedBrowser.goBack();
    await this.#waitForNavigation(tab);
    await this.#settle(tab, { timeout: 1500, quiet: 80 });
    this.#adoptTab(tab);
    return this.#pageResult(tab);
  }

  async forward() {
    const tab = this.#targetTab();
    tab.linkedBrowser.goForward();
    await this.#waitForNavigation(tab);
    await this.#settle(tab, { timeout: 1500, quiet: 80 });
    this.#adoptTab(tab);
    return this.#pageResult(tab);
  }

  async reload() {
    const tab = this.#targetTab();
    tab.linkedBrowser.reload();
    await this.#waitForNavigation(tab);
    await this.#settle(tab, { timeout: 1500, quiet: 80 });
    this.#adoptTab(tab);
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
    await this.#waitForNavigation(tab, target);
    await this.#settle(tab, { timeout: 1500, quiet: 80 });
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

  // eslint-disable-next-line complexity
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
    const viewportRequest = !fullPage && !ref;
    let visual = null;
    let cacheKey = "";
    if (viewportRequest) {
      try {
        visual = await this.#query(tab, "DevSpace:VisualState");
      } catch {
        visual = null;
      }
      if (visual?.cacheable) {
        cacheKey = hashToken(
          `${visual.url}|${visual.width}x${visual.height}|${visual.scrollX},${visual.scrollY}|${visual.mutationSerial}`
        );
        const cached = this.#screenshotCache.get(cacheKey);
        if (cached) {
          this.#screenshotCache.delete(cacheKey);
          this.#screenshotCache.set(cacheKey, cached);
          return {
            ...cached.result,
            cache: {
              hit: true,
              key: cacheKey,
              ageMs: Date.now() - cached.cachedAt,
            },
          };
        }
      }
    }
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
    const result = {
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
        redacted: redactedFields > 0,
      },
    };
    if (viewportRequest && visual?.cacheable && cacheKey) {
      this.#screenshotCache.set(cacheKey, {
        result,
        cachedAt: Date.now(),
      });
      while (this.#screenshotCache.size > 8) {
        this.#screenshotCache.delete(this.#screenshotCache.keys().next().value);
      }
      return {
        ...result,
        cache: { hit: false, key: cacheKey },
      };
    }
    return result;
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
    await this.#settle(tab, { timeout: 1500, quiet: 80 });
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

  // eslint-disable-next-line complexity
  async handle(method, params = {}) {
    const started = Date.now();
    this.#actorMs = 0;
    this.#settleMs = 0;
    let result;
    switch (method) {
      case "snapshot":
        result = await this.snapshot(params);
        break;
      case "pageInfo":
        result = await this.pageInfo();
        break;
      case "pageMeta":
        result = this.pageMeta();
        break;
      case "waitFor":
        result = await this.waitFor(params);
        break;
      case "describeTarget":
        result = await this.describeTarget(params.target);
        break;
      case "checkTarget":
        result = await this.checkTarget(params.target);
        break;
      case "parallelRead":
        result = await this.parallelRead(params);
        break;
      case "batch":
        result = await this.batch(params);
        break;
      case "resetTask":
        result = await this.resetTask();
        break;
      case "describe":
        result = await this.describe(params);
        break;
      case "screenshot":
        result = await this.screenshot(params);
        break;
      case "clearHighlight":
        result = await this.clearHighlight();
        break;
      case "tabs":
        result = await this.tabs();
        break;
      case "click":
        result = await this.click(params);
        break;
      case "type":
        result = await this.type(params);
        break;
      case "select":
        result = await this.select(params);
        break;
      case "scroll":
        result = await this.scroll(params);
        break;
      case "hover":
        result = await this.hover(params);
        break;
      case "drag":
        result = await this.drag(params);
        break;
      case "key":
        result = await this.key(params);
        break;
      case "upload":
        result = await this.upload(params);
        break;
      case "download":
        result = await this.download(params);
        break;
      case "downloads":
        result = await this.downloads(params);
        break;
      case "navigate":
        result = await this.navigate(params);
        break;
      case "back":
        result = await this.back();
        break;
      case "forward":
        result = await this.forward();
        break;
      case "reload":
        result = await this.reload();
        break;
      case "tabOpen":
        result = await this.tabOpen(params);
        break;
      case "tabSwitch":
        result = await this.tabSwitch(params);
        break;
      case "tabClose":
        result = await this.tabClose(params);
        break;
      case "projects":
        result = await this.projects();
        break;
      case "resources":
        result = await this.resources(params);
        break;
      case "openResource":
        result = await this.openResource(params);
        break;
      case "saveSnapshot":
        result = await this.saveSnapshot(params);
        break;
      default:
        throw new Error(`Unknown browser bridge method: ${method}`);
    }
    if (result && typeof result === "object" && !Array.isArray(result)) {
      result.__devspaceTrace = {
        totalMs: Date.now() - started,
        actorMs: Math.round(this.#actorMs),
        settleMs: Math.round(this.#settleMs),
      };
    }
    return result;
  }
}
