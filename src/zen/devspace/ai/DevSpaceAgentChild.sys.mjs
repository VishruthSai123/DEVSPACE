/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

const MAX_ELEMENTS = 200;
const MAX_TEXT = 2400;
const MAX_TEXT_REQUEST = 12000;
const MAX_SECTIONS = 12;
const MAX_SURFACES = 24;
const MAX_SENSITIVE_RECTS = 200;
const MAX_DELTA_SINCE_FULL = 10;
const SENSITIVE_SELECTOR =
  "input, textarea, [contenteditable='true'], [data-sensitive='true']";
const SELECTOR = [
  "a[href]",
  "button",
  "input:not([type='hidden'])",
  "select",
  "textarea",
  "summary",
  "[role='button']",
  "[role='link']",
  "[role='tab']",
  "[role='menuitem']",
  "[role='checkbox']",
  "[role='radio']",
  "[role='switch']",
  "[contenteditable='true']",
  "[tabindex]:not([tabindex='-1'])",
].join(",");

function collapse(value) {
  return String(value ?? "")
    .replace(/\s+/g, " ")
    .trim();
}

export class DevSpaceAgentChild extends JSWindowActorChild {
  #refs = new Map();
  #refByElement = new WeakMap();
  #nextRef = 1;
  #snapshotState = null;
  #mutationSerial = 0;
  #mutationObserver = null;
  #visualEventsDoc = null;
  #overlayHost = null;
  #overlayShadow = null;
  #overlayCursor = null;
  #overlayTarget = null;
  #overlayLabel = null;
  #overlayTimer = 0;
  #overlayPoint = null;

  receiveMessage(message) {
    switch (message.name) {
      case "DevSpace:Snapshot":
        return this.#snapshot(message.data);
      case "DevSpace:Click":
        return this.#click(message.data);
      case "DevSpace:Type":
        return this.#type(message.data);
      case "DevSpace:Select":
        return this.#select(message.data);
      case "DevSpace:Scroll":
        return this.#scroll(message.data);
      case "DevSpace:Hover":
        return this.#hover(message.data);
      case "DevSpace:Drag":
        return this.#drag(message.data);
      case "DevSpace:Key":
        return this.#key(message.data);
      case "DevSpace:Rect":
        return this.#rect(message.data);
      case "DevSpace:Upload":
        return this.#upload(message.data);
      case "DevSpace:PageInfo":
        return this.#pageInfo();
      case "DevSpace:Describe":
        return this.#describe(message.data);
      case "DevSpace:SensitiveRects":
        return this.#sensitiveRects();
      case "DevSpace:WaitSettled":
        return this.#waitSettled(message.data);
      case "DevSpace:WaitFor":
        return this.#waitFor(message.data);
      case "DevSpace:Batch":
        return this.#batch(message.data);
      case "DevSpace:DescribeTarget":
        return this.#describeBatchTarget(message.data?.target);
      case "DevSpace:CheckTarget":
        return this.#checkBatchTarget(message.data?.target);
      case "DevSpace:VisualState":
        return this.#visualState();
      case "DevSpace:Reset":
        return this.#reset();
      case "DevSpace:ClearHighlight":
        this.#clearOverlay();
        return { ok: true };
      default:
        throw new Error(`Unknown DEVSPACE agent message: ${message.name}`);
    }
  }

  didDestroy() {
    this.#clearOverlayTimer();
    this.#mutationObserver?.disconnect();
    this.#mutationObserver = null;
  }

  #window() {
    const win = this.contentWindow;
    if (!win) {
      throw new Error("The page is not available.");
    }
    return win;
  }

  #resolve(ref) {
    const element = this.#refs.get(String(ref));
    if (!element || !element.isConnected) {
      throw new Error("Element reference not found. Take a new snapshot.");
    }
    return element;
  }

  #isSensitive(element) {
    if (element.tagName === "INPUT" && element.type === "password") {
      return true;
    }
    const autocomplete = (
      element.getAttribute("autocomplete") || ""
    ).toLowerCase();
    return (
      /(current-password|new-password|one-time-code|cc-|credit-card)/.test(
        autocomplete
      ) || element.getAttribute("data-sensitive") === "true"
    );
  }

  #isVisible(element) {
    const rect = element.getBoundingClientRect();
    if (rect.width < 1 || rect.height < 1) {
      return false;
    }
    if (typeof element.checkVisibility === "function") {
      return element.checkVisibility({
        checkOpacity: true,
        checkVisibilityCSS: true,
      });
    }
    const style = element.documentGlobal?.getComputedStyle(element);
    return (
      !style ||
      (style.display !== "none" &&
        style.visibility !== "hidden" &&
        style.visibility !== "collapse" &&
        style.opacity !== "0")
    );
  }

  #frameOffset(element) {
    const win = this.#window();
    let x = 0;
    let y = 0;
    let view = element.documentGlobal;
    while (view && view !== win) {
      const frame = view.frameElement;
      if (!frame) {
        break;
      }
      const rect = frame.getBoundingClientRect();
      x += rect.left + (frame.clientLeft || 0);
      y += rect.top + (frame.clientTop || 0);
      view = frame.documentGlobal;
    }
    return { x, y };
  }

  #elementRect(element) {
    const rect = element.getBoundingClientRect();
    const offset = this.#frameOffset(element);
    return {
      x: rect.left + offset.x,
      y: rect.top + offset.y,
      width: rect.width,
      height: rect.height,
    };
  }

  #elementPoint(element) {
    const rect = this.#elementRect(element);
    return {
      x: rect.x + rect.width / 2,
      y: rect.y + rect.height / 2,
      rect,
      element,
    };
  }

  #normalizePoint(x, y) {
    const nx = Number(x);
    const ny = Number(y);
    if (!Number.isFinite(nx) || !Number.isFinite(ny)) {
      throw new Error("Coordinates must be numbers in viewport CSS pixels.");
    }
    const win = this.#window();
    const width = win.innerWidth || 0;
    const height = win.innerHeight || 0;
    if (nx < 0 || ny < 0 || nx > width || ny > height) {
      throw new Error(
        `Coordinates (${Math.round(nx)}, ${Math.round(ny)}) are outside the page viewport (${Math.round(width)} × ${Math.round(height)} CSS px). Scroll or take a new viewport screenshot.`
      );
    }
    return { x: nx, y: ny };
  }

  #readPoint(params = {}, xKey = "x", yKey = "y") {
    const hasX =
      params?.[xKey] !== undefined &&
      params?.[xKey] !== null &&
      params?.[xKey] !== "";
    const hasY =
      params?.[yKey] !== undefined &&
      params?.[yKey] !== null &&
      params?.[yKey] !== "";
    if (!hasX && !hasY) {
      return null;
    }
    if (!hasX || !hasY) {
      throw new Error("Both x and y coordinates are required.");
    }
    return this.#normalizePoint(params[xKey], params[yKey]);
  }

  #resolveEndpoint(params, refKey, xKey, yKey, action) {
    const coordinates = this.#readPoint(params, xKey, yKey);
    if (coordinates) {
      if (params?.[refKey]) {
        throw new Error("Use either a snapshot ref or coordinates, not both.");
      }
      return { ...coordinates, rect: null, element: null };
    }
    const ref = params?.[refKey];
    if (!ref) {
      throw new Error(
        `${action} needs a snapshot ref or viewport coordinates.`
      );
    }
    const element = this.#resolve(ref);
    element.scrollIntoView({ block: "center", inline: "center" });
    return this.#elementPoint(element);
  }

  #synthMouse(type, x, y, options = {}) {
    const win = this.#window();
    if (typeof win.synthesizeMouseEvent !== "function") {
      throw new Error("Native mouse synthesis is not available in this page.");
    }
    const data = {
      button: options.button ?? 0,
      clickCount: options.clickCount ?? 0,
      modifiers: options.modifiers ?? 0,
      inputSource: 1,
    };
    if (options.buttons !== undefined) {
      data.buttons = options.buttons;
    }
    if (options.identifier !== undefined) {
      data.identifier = options.identifier;
    }
    win.synthesizeMouseEvent(type, x, y, data, {
      isDOMEventSynthesized: true,
      isWidgetEventSynthesized: false,
      isAsyncEnabled: false,
    });
  }

  #synthClick(x, y) {
    this.#synthMouse("mousemove", x, y, { clickCount: 0 });
    this.#synthMouse("mousedown", x, y, {
      button: 0,
      buttons: 1,
      clickCount: 1,
    });
    this.#synthMouse("mouseup", x, y, {
      button: 0,
      buttons: 0,
      clickCount: 1,
    });
  }

  #synthDrag(from, to) {
    this.#synthMouse("mousemove", from.x, from.y, { clickCount: 0 });
    this.#synthMouse("mousedown", from.x, from.y, {
      button: 0,
      buttons: 1,
      clickCount: 1,
    });
    const steps = 10;
    for (let step = 1; step <= steps; step++) {
      const x = from.x + ((to.x - from.x) * step) / steps;
      const y = from.y + ((to.y - from.y) * step) / steps;
      this.#synthMouse("mousemove", x, y, {
        button: 0,
        buttons: 1,
        clickCount: 0,
      });
    }
    this.#synthMouse("mouseup", to.x, to.y, {
      button: 0,
      buttons: 0,
      clickCount: 1,
    });
  }

  #hitAtPoint(x, y) {
    const win = this.#window();
    let element = null;
    try {
      element = win.document.elementFromPoint(x, y);
    } catch {
      element = null;
    }
    if (!element) {
      return { element: null, tag: "", text: "", href: "" };
    }
    return {
      element,
      tag: element.tagName.toLowerCase(),
      text: this.#textOf(element, false),
      href: element.tagName === "A" ? String(element.href || "") : "",
    };
  }

  #clearOverlayTimer() {
    if (this.#overlayTimer) {
      try {
        this.contentWindow?.clearTimeout(this.#overlayTimer);
      } catch {
        // The page is already gone.
      }
      this.#overlayTimer = 0;
    }
  }

  #ensureOverlay() {
    const win = this.#window();
    const doc = win.document;
    if (
      this.#overlayHost?.isConnected &&
      this.#overlayHost.ownerDocument === doc &&
      this.#overlayShadow
    ) {
      return this.#overlayHost;
    }
    const host = doc.createElement("div");
    host.setAttribute("aria-hidden", "true");
    host.setAttribute("popover", "manual");
    const styles = {
      all: "initial",
      position: "fixed",
      inset: "auto",
      top: "0",
      left: "0",
      width: "100vw",
      height: "100vh",
      margin: "0",
      padding: "0",
      border: "0",
      background: "transparent",
      overflow: "visible",
      "pointer-events": "none",
      "z-index": "2147483647",
      display: "block",
    };
    for (const [name, value] of Object.entries(styles)) {
      host.style.setProperty(name, value, "important");
    }
    const shadow = host.attachShadow({ mode: "closed" });
    const style = doc.createElement("style");
    style.textContent = `
      :host { all: initial; }
      .devspace-target {
        position: fixed;
        left: 0;
        top: 0;
        box-sizing: border-box;
        border: 2px solid #ff3d71;
        border-radius: 8px;
        background: rgba(255, 61, 113, 0.13);
        box-shadow: 0 0 0 1px rgba(255, 255, 255, 0.9), 0 0 0 5px rgba(255, 61, 113, 0.22);
        pointer-events: none;
        opacity: 0;
        transition: opacity 120ms ease;
      }
      .devspace-target.is-point {
        width: 34px;
        height: 34px;
        border-radius: 999px;
        background: transparent;
        box-shadow: 0 0 0 2px #ffffff, 0 0 0 5px rgba(255, 61, 113, 0.7);
      }
      .devspace-cursor {
        position: fixed;
        left: 0;
        top: 0;
        width: 24px;
        height: 24px;
        margin: -2px 0 0 -2px;
        pointer-events: none;
        opacity: 0;
        filter: drop-shadow(0 2px 3px rgba(0, 0, 0, 0.45));
        transition: transform 160ms cubic-bezier(0.2, 0.8, 0.2, 1), opacity 120ms ease;
        will-change: transform;
      }
      .devspace-cursor svg {
        display: block;
        width: 24px;
        height: 24px;
      }
      .devspace-label {
        position: fixed;
        left: 0;
        top: 0;
        max-width: 260px;
        overflow: hidden;
        padding: 3px 8px;
        border: 1px solid rgba(255, 255, 255, 0.22);
        border-radius: 999px;
        background: #111827;
        color: #ffffff;
        font: 600 11px/1.35 system-ui, -apple-system, "Segoe UI", sans-serif;
        letter-spacing: 0.01em;
        text-overflow: ellipsis;
        white-space: nowrap;
        pointer-events: none;
        opacity: 0;
        box-shadow: 0 2px 8px rgba(0, 0, 0, 0.35);
        transition: opacity 120ms ease;
      }
    `;
    const target = doc.createElement("div");
    target.className = "devspace-target";
    const cursor = doc.createElement("div");
    cursor.className = "devspace-cursor";
    const svg = doc.createElementNS("http://www.w3.org/2000/svg", "svg");
    svg.setAttribute("viewBox", "0 0 24 24");
    svg.setAttribute("aria-hidden", "true");
    const path = doc.createElementNS("http://www.w3.org/2000/svg", "path");
    path.setAttribute("d", "M4 2.4 L20 11.4 L12.7 12.9 L9.1 20.6 Z");
    path.setAttribute("fill", "#ff3d71");
    path.setAttribute("stroke", "#ffffff");
    path.setAttribute("stroke-width", "1.7");
    path.setAttribute("stroke-linejoin", "round");
    svg.append(path);
    cursor.append(svg);
    const label = doc.createElement("div");
    label.className = "devspace-label";
    shadow.append(style, target, cursor, label);
    const root = doc.documentElement || doc.body;
    if (!root) {
      throw new Error("The page is not ready for action highlighting.");
    }
    root.append(host);
    try {
      host.showPopover?.();
    } catch {
      host.removeAttribute("popover");
    }
    this.#overlayHost = host;
    this.#overlayShadow = shadow;
    this.#overlayTarget = target;
    this.#overlayCursor = cursor;
    this.#overlayLabel = label;
    return host;
  }

  #showOverlay({ x, y, targetRect = null, to = null, label = "Action" }) {
    let win;
    let elements;
    try {
      win = this.#window();
      this.#ensureOverlay();
      elements = {
        target: this.#overlayTarget,
        cursor: this.#overlayCursor,
        label: this.#overlayLabel,
      };
    } catch {
      return;
    }
    if (!elements.target || !elements.cursor || !elements.label) {
      return;
    }
    this.#clearOverlayTimer();
    const viewportWidth = win.innerWidth || 1;
    const viewportHeight = win.innerHeight || 1;
    const end = to || { x, y };
    const start = to
      ? { x: x - 4, y: y - 4 }
      : this.#overlayPoint || {
          x: Math.max(4, x - 26),
          y: Math.max(4, y - 22),
        };
    elements.cursor.style.transform = `translate(${start.x}px, ${start.y}px)`;
    elements.cursor.style.opacity = "1";
    if (targetRect && targetRect.width > 0 && targetRect.height > 0) {
      const width = Math.max(8, targetRect.width);
      const height = Math.max(8, targetRect.height);
      elements.target.className = "devspace-target";
      elements.target.style.left = `${targetRect.x}px`;
      elements.target.style.top = `${targetRect.y}px`;
      elements.target.style.width = `${width}px`;
      elements.target.style.height = `${height}px`;
    } else {
      const size = 34;
      elements.target.className = "devspace-target is-point";
      elements.target.style.left = `${x - size / 2}px`;
      elements.target.style.top = `${y - size / 2}px`;
      elements.target.style.width = "34px";
      elements.target.style.height = "34px";
    }
    elements.target.style.opacity = "1";
    elements.target.animate?.(
      [{ opacity: 0.45 }, { opacity: 1 }, { opacity: 0.6 }, { opacity: 1 }],
      { duration: 750, easing: "ease-out" }
    );
    elements.label.textContent = `DEVSPACE · ${label}`;
    const labelRect = elements.target.getBoundingClientRect();
    const labelX = Math.min(
      Math.max(4, labelRect.left),
      Math.max(4, viewportWidth - 164)
    );
    const labelY =
      labelRect.top > 34
        ? labelRect.top - 27
        : Math.min(viewportHeight - 24, labelRect.bottom + 7);
    elements.label.style.transform = `translate(${labelX}px, ${labelY}px)`;
    elements.label.style.opacity = "1";
    win.requestAnimationFrame(() => {
      if (this.#overlayCursor) {
        this.#overlayCursor.style.transform = `translate(${end.x}px, ${end.y}px)`;
      }
    });
    this.#overlayPoint = { x: end.x, y: end.y };
    this.#overlayTimer = win.setTimeout(() => this.#hideOverlay(), 1700);
  }

  #hideOverlay() {
    this.#clearOverlayTimer();
    for (const node of [
      this.#overlayTarget,
      this.#overlayCursor,
      this.#overlayLabel,
    ]) {
      if (node) {
        node.style.opacity = "0";
      }
    }
  }

  #clearOverlay() {
    this.#clearOverlayTimer();
    if (this.#overlayHost) {
      try {
        this.#overlayHost.remove();
      } catch {
        // The page is already gone.
      }
    }
    this.#overlayHost = null;
    this.#overlayShadow = null;
    this.#overlayCursor = null;
    this.#overlayTarget = null;
    this.#overlayLabel = null;
    this.#overlayPoint = null;
  }

  #surfaceInfo(element, offset, context) {
    if (
      element.tagName === "SVG" &&
      (element.ownerSVGElement || element.parentElement?.closest("svg"))
    ) {
      return null;
    }
    if (!this.#isVisible(element)) {
      return null;
    }
    const rect = element.getBoundingClientRect();
    const tag = element.tagName.toLowerCase();
    if (tag === "svg" && (rect.width < 140 || rect.height < 100)) {
      return null;
    }
    if (tag !== "canvas" && rect.width < 24 && rect.height < 24) {
      return null;
    }
    const x = Math.round(rect.left + offset.x);
    const y = Math.round(rect.top + offset.y);
    const width = Math.round(rect.width);
    const height = Math.round(rect.height);
    if (x + width < 0 || y + height < 0) {
      return null;
    }
    if (x > this.#window().innerWidth || y > this.#window().innerHeight) {
      return null;
    }
    const label = collapse(
      element.getAttribute("aria-label") ||
        element.getAttribute("title") ||
        element.getAttribute("alt") ||
        element.id ||
        ""
    ).slice(0, 120);
    const surface = {
      tag,
      rect: [x, y, width, height],
    };
    const role = element.getAttribute("role") || "";
    if (role) {
      surface.role = role;
    }
    if (label) {
      surface.label = label;
    }
    if (context.frame) {
      surface.frame = String(context.frame).slice(0, 300);
    }
    if (context.shadow) {
      surface.shadow = true;
    }
    if (tag === "canvas") {
      surface.pixel = [element.width || 0, element.height || 0];
    }
    if (typeof element.tabIndex === "number" && element.tabIndex >= 0) {
      surface.focusable = true;
    }
    return surface;
  }

  #collectSurfaces(root, offset, context, surfaces, depth = 0) {
    if (depth > 4 || surfaces.length >= MAX_SURFACES) {
      return;
    }
    for (const element of root.querySelectorAll("canvas, embed, object, svg")) {
      if (surfaces.length >= MAX_SURFACES) {
        return;
      }
      const surface = this.#surfaceInfo(element, offset, context);
      if (surface) {
        surfaces.push(surface);
      }
    }
    let visited = 0;
    for (const element of root.querySelectorAll("*")) {
      if (++visited > 4000) {
        break;
      }
      if (element.shadowRoot) {
        this.#collectSurfaces(
          element.shadowRoot,
          offset,
          { ...context, shadow: true },
          surfaces,
          depth + 1
        );
      }
      if (element.tagName === "IFRAME" || element.tagName === "FRAME") {
        let childDoc = null;
        try {
          childDoc = element.contentDocument;
        } catch {
          childDoc = null;
        }
        if (childDoc) {
          const rect = element.getBoundingClientRect();
          this.#collectSurfaces(
            childDoc,
            {
              x: offset.x + rect.left + (element.clientLeft || 0),
              y: offset.y + rect.top + (element.clientTop || 0),
            },
            { ...context, frame: String(element.src || "iframe") },
            surfaces,
            depth + 1
          );
        }
      }
    }
  }

  #sensitiveRects() {
    const win = this.#window();
    const doc = win.document;
    const rects = [];
    const seen = new Set();
    const walk = (root, offset, depth = 0) => {
      if (depth > 4 || rects.length >= MAX_SENSITIVE_RECTS) {
        return;
      }
      for (const element of root.querySelectorAll(SENSITIVE_SELECTOR)) {
        if (rects.length >= MAX_SENSITIVE_RECTS) {
          return;
        }
        if (seen.has(element) || !this.#isVisible(element)) {
          continue;
        }
        if (!this.#isSensitive(element)) {
          continue;
        }
        seen.add(element);
        const rect = element.getBoundingClientRect();
        const pad = 2;
        rects.push({
          x: rect.left + offset.x - pad,
          y: rect.top + offset.y - pad,
          width: rect.width + pad * 2,
          height: rect.height + pad * 2,
          tag: element.tagName.toLowerCase(),
        });
      }
      let visited = 0;
      for (const element of root.querySelectorAll("*")) {
        if (++visited > 4000) {
          break;
        }
        if (element.shadowRoot) {
          walk(element.shadowRoot, offset, depth + 1);
        }
        if (element.tagName === "IFRAME" || element.tagName === "FRAME") {
          let childDoc = null;
          try {
            childDoc = element.contentDocument;
          } catch {
            childDoc = null;
          }
          if (childDoc) {
            const rect = element.getBoundingClientRect();
            walk(
              childDoc,
              {
                x: offset.x + rect.left + (element.clientLeft || 0),
                y: offset.y + rect.top + (element.clientTop || 0),
              },
              depth + 1
            );
          }
        }
      }
    };
    walk(doc, { x: 0, y: 0 });
    return {
      rects,
      count: rects.length,
      scrollX: win.scrollX,
      scrollY: win.scrollY,
      viewportWidth: win.innerWidth,
      viewportHeight: win.innerHeight,
      pageWidth: doc.documentElement?.scrollWidth || 0,
      pageHeight: doc.documentElement?.scrollHeight || 0,
    };
  }

  #textOf(element, sensitive) {
    if (element.tagName === "SELECT") {
      return collapse(
        element.selectedOptions?.[0]?.textContent || element.value || ""
      ).slice(0, 180);
    }
    if (element.tagName === "INPUT" || element.tagName === "TEXTAREA") {
      if (sensitive) {
        return "[redacted]";
      }
      return collapse(element.value || "").slice(0, 180);
    }
    return collapse(
      element.innerText ||
        element.getAttribute("aria-label") ||
        element.getAttribute("title") ||
        element.getAttribute("alt") ||
        ""
    ).slice(0, 180);
  }

  #rootText(root) {
    const doc = root.nodeType === 9 ? root : root.ownerDocument;
    if (!doc) {
      return "";
    }
    const walker = doc.createTreeWalker(root, 4);
    let text = "";
    let node;
    while ((node = walker.nextNode())) {
      const parent = node.parentElement;
      if (!parent) {
        continue;
      }
      const tag = parent.tagName;
      if (
        tag === "SCRIPT" ||
        tag === "STYLE" ||
        tag === "NOSCRIPT" ||
        tag === "TEMPLATE"
      ) {
        continue;
      }
      text += `${node.nodeValue} `;
      if (text.length > 4000) {
        break;
      }
    }
    return text;
  }

  #collectText(root, depth = 0) {
    let text = String(
      root.body?.innerText || root.documentElement?.innerText || ""
    );
    if (depth >= 2) {
      return text;
    }
    let visited = 0;
    for (const element of root.querySelectorAll("*")) {
      if (++visited > 3000) {
        break;
      }
      if (element.shadowRoot) {
        text += `\n${this.#rootText(element.shadowRoot)}`;
      }
      if (element.tagName === "IFRAME" || element.tagName === "FRAME") {
        try {
          if (element.contentDocument) {
            text += `\n${this.#collectText(element.contentDocument, depth + 1)}`;
          }
        } catch {
          // Cross-origin frames are not readable.
        }
      }
    }
    return text;
  }

  #collectElements(root, context, add) {
    for (const element of root.querySelectorAll(SELECTOR)) {
      add(element, context);
    }
    let visited = 0;
    for (const element of root.querySelectorAll("*")) {
      if (++visited > 4000) {
        break;
      }
      if (element.shadowRoot) {
        this.#collectElements(
          element.shadowRoot,
          { ...context, shadow: true },
          add
        );
      }
      if (element.tagName === "IFRAME" || element.tagName === "FRAME") {
        let childDoc = null;
        try {
          childDoc = element.contentDocument;
        } catch {
          childDoc = null;
        }
        if (childDoc) {
          this.#collectElements(
            childDoc,
            { ...context, frame: String(element.src || "iframe") },
            add
          );
        }
      }
    }
  }

  #ensureMutationObserver() {
    if (this.#mutationObserver) {
      return;
    }
    try {
      const win = this.#window();
      const root = win.document.documentElement || win.document;
      if (!root) {
        return;
      }
      this.#mutationObserver = new win.MutationObserver(() => {
        this.#mutationSerial += 1;
      });
      this.#mutationObserver.observe(root, {
        subtree: true,
        childList: true,
        attributes: true,
        characterData: true,
      });
      const doc = win.document;
      if (this.#visualEventsDoc !== doc) {
        const bump = () => {
          this.#mutationSerial += 1;
        };
        doc.addEventListener("input", bump, true);
        doc.addEventListener("change", bump, true);
        this.#visualEventsDoc = doc;
      }
    } catch {
      this.#mutationObserver = null;
    }
  }

  #roleFor(element) {
    const explicit = element.getAttribute("role");
    if (explicit) {
      return explicit;
    }
    const tag = element.tagName;
    if (tag === "A") {
      return "link";
    }
    if (tag === "BUTTON" || tag === "SUMMARY") {
      return "button";
    }
    if (tag === "SELECT") {
      return "combobox";
    }
    if (tag === "TEXTAREA") {
      return "textbox";
    }
    if (tag === "INPUT") {
      const type = (element.getAttribute("type") || "text").toLowerCase();
      if (type === "checkbox" || type === "radio" || type === "range") {
        return type;
      }
      if (
        type === "button" ||
        type === "submit" ||
        type === "reset" ||
        type === "file"
      ) {
        return "button";
      }
      return "textbox";
    }
    if (element.isContentEditable) {
      return "textbox";
    }
    return "";
  }

  #accessibleName(element) {
    const labelledBy = element.getAttribute("aria-labelledby");
    if (labelledBy) {
      const parts = labelledBy
        .split(/\s+/)
        .map(id => element.ownerDocument?.getElementById(id)?.innerText || "")
        .filter(Boolean);
      if (parts.length) {
        return collapse(parts.join(" ")).slice(0, 120);
      }
    }
    const fromLabel =
      element.labels?.[0]?.innerText ||
      element.getAttribute("aria-label") ||
      element.getAttribute("alt") ||
      element.getAttribute("title") ||
      element.getAttribute("placeholder") ||
      "";
    if (fromLabel) {
      return collapse(fromLabel).slice(0, 120);
    }
    if (
      ["A", "BUTTON", "SUMMARY"].includes(element.tagName) ||
      element.isContentEditable
    ) {
      return collapse(element.innerText || element.textContent || "").slice(
        0,
        120
      );
    }
    return collapse(element.getAttribute("name") || "").slice(0, 120);
  }

  #selectorFor(element) {
    const win = this.#window();
    const root = element.getRootNode?.();
    const doc = element.ownerDocument;
    const unique = selector => {
      try {
        return (
          (root?.querySelectorAll?.(selector) || doc.querySelectorAll(selector))
            .length === 1
        );
      } catch {
        return false;
      }
    };
    const attrString = value =>
      `"${String(value).replace(/\\/g, "\\\\").replace(/"/g, '\\"')}"`;
    if (element.id) {
      const selector = `#${win.CSS.escape(element.id)}`;
      let byId = null;
      try {
        byId =
          root?.getElementById?.(element.id) || doc.getElementById(element.id);
      } catch {
        byId = null;
      }
      if (byId === element) {
        return selector;
      }
      if (unique(selector)) {
        return selector;
      }
    }
    for (const attr of [
      "data-testid",
      "data-test",
      "name",
      "aria-label",
      "placeholder",
    ]) {
      const value = element.getAttribute(attr);
      if (value) {
        const selector = `${element.tagName.toLowerCase()}[${attr}=${attrString(value)}]`;
        if (unique(selector)) {
          return selector;
        }
      }
    }
    if (element.tagName === "A" && element.getAttribute("href")) {
      const selector = `a[href=${attrString(element.getAttribute("href"))}]`;
      if (unique(selector)) {
        return selector;
      }
    }
    const parts = [];
    let node = element;
    for (let depth = 0; node && depth < 5; depth++) {
      let part = node.tagName.toLowerCase();
      if (node.id && depth === 0) {
        parts.unshift(`#${win.CSS.escape(node.id)}`);
        break;
      }
      const parent = node.parentElement;
      if (parent) {
        const siblings = Array.from(parent.children).filter(
          child => child.tagName === node.tagName
        );
        if (siblings.length > 1) {
          part += `:nth-of-type(${siblings.indexOf(node) + 1})`;
        }
      }
      parts.unshift(part);
      if (!parent || parent === doc.documentElement || parent === doc.body) {
        break;
      }
      node = parent;
    }
    return parts.join(" > ");
  }

  #isOccluded(element, rect) {
    const view = element.documentGlobal;
    const doc = element.ownerDocument;
    if (!view || !doc) {
      return false;
    }
    const cx = rect.x + rect.width / 2;
    const cy = rect.y + rect.height / 2;
    if (cx < 0 || cy < 0 || cx > view.innerWidth || cy > view.innerHeight) {
      return false;
    }
    let hit = null;
    try {
      const root = element.getRootNode?.();
      hit =
        (root && typeof root.elementFromPoint === "function"
          ? root.elementFromPoint(cx, cy)
          : null) || doc.elementFromPoint(cx, cy);
    } catch {
      hit = null;
    }
    if (
      !hit ||
      hit === element ||
      element.contains(hit) ||
      hit.contains(element)
    ) {
      return false;
    }
    const label = hit.closest?.("label");
    if (label && (label.control === element || label.contains(element))) {
      return false;
    }
    const host = element.getRootNode?.()?.host;
    if (host && (hit === host || host.contains(hit))) {
      return false;
    }
    return true;
  }

  #serializeElement(element, ref, sensitive, context = {}) {
    const win = this.#window();
    const rect = this.#elementRect(element);
    const tag = element.tagName.toLowerCase();
    const role = this.#roleFor(element);
    const label = this.#accessibleName(element);
    const attrType = (element.getAttribute("type") || "").toLowerCase();
    const type = tag === "input" ? attrType || "text" : "";
    const placeholder = element.getAttribute("placeholder") || "";
    const hasValue =
      tag === "textarea" ||
      tag === "select" ||
      element.isContentEditable ||
      (tag === "input" &&
        !["checkbox", "radio", "file", "button", "submit", "reset"].includes(
          type
        ));
    const isCheckable =
      (tag === "input" && ["checkbox", "radio"].includes(type)) ||
      ["checkbox", "radio", "switch"].includes(role) ||
      element.hasAttribute("aria-checked");
    const files =
      tag === "input" && type === "file"
        ? Array.from(element.files || [])
            .map(file => file.name)
            .slice(0, 10)
        : null;
    const text =
      tag === "input" || tag === "textarea"
        ? ""
        : this.#textOf(element, sensitive);
    let value = null;
    if (hasValue) {
      value = sensitive
        ? "[redacted]"
        : String(element.value ?? "").slice(0, 160);
    }
    return {
      ref,
      role,
      tag,
      label,
      rect: [
        Math.round(rect.x),
        Math.round(rect.y),
        Math.round(rect.width),
        Math.round(rect.height),
      ],
      selector: this.#selectorFor(element),
      type,
      name: element.getAttribute("name") || "",
      placeholder:
        placeholder && placeholder !== label ? placeholder.slice(0, 120) : "",
      href:
        tag === "a" && element.href ? String(element.href).slice(0, 500) : "",
      value,
      files,
      checked: isCheckable
        ? !!(element.checked ?? element.getAttribute("aria-checked") === "true")
        : null,
      disabled:
        !!element.disabled || element.getAttribute("aria-disabled") === "true",
      readonly: !!element.readOnly,
      required: !!element.required,
      sensitive: !!sensitive,
      shadow: !!context.shadow,
      frame: String(context.frame || "").slice(0, 300),
      occluded: this.#isOccluded(element, rect),
      offscreen:
        rect.x + rect.width <= 0 ||
        rect.y + rect.height <= 0 ||
        rect.x >= win.innerWidth ||
        rect.y >= win.innerHeight,
      text,
    };
  }

  #presentElement(el) {
    const out = { ref: el.ref, role: el.role, tag: el.tag };
    if (el.label) {
      out.label = el.label;
    }
    out.rect = el.rect;
    out.selector = el.selector;
    if (el.type) {
      out.type = el.type;
    }
    if (el.name) {
      out.name = el.name;
    }
    if (el.href) {
      out.href = el.href;
    }
    if (el.placeholder) {
      out.placeholder = el.placeholder;
    }
    if (el.value !== null && el.value !== "") {
      out.value = el.value;
    }
    if (el.files?.length) {
      out.files = el.files;
    }
    if (el.checked !== null) {
      out.checked = el.checked;
    }
    for (const key of [
      "disabled",
      "readonly",
      "required",
      "sensitive",
      "shadow",
      "occluded",
      "offscreen",
    ]) {
      if (el[key]) {
        out[key] = true;
      }
    }
    if (el.frame) {
      out.frame = el.frame;
    }
    if (el.text && el.text !== el.label && el.text !== el.value) {
      out.text = el.text;
    }
    return out;
  }

  #diffElement(before, after) {
    const partial = { ref: after.ref };
    let changed = false;
    for (const key of Object.keys(after)) {
      if (key === "ref") {
        continue;
      }
      if (JSON.stringify(before[key]) !== JSON.stringify(after[key])) {
        partial[key] = after[key];
        changed = true;
      }
    }
    return changed ? partial : null;
  }

  #collectSections(maxText) {
    const win = this.#window();
    const sections = [];
    let used = 0;
    let truncated = false;
    const seen = new Set();
    const addHeading = text => {
      if (sections.length >= MAX_SECTIONS) {
        truncated = true;
        return;
      }
      const heading = collapse(text).slice(0, 120);
      if (!heading) {
        return;
      }
      sections.push({ heading, text: "" });
    };
    const addBody = text => {
      const body = collapse(text);
      if (!body) {
        return;
      }
      if (used >= maxText) {
        truncated = true;
        return;
      }
      const slice =
        body.length > maxText - used ? body.slice(0, maxText - used) : body;
      if (slice.length < body.length) {
        truncated = true;
      }
      let current = sections[sections.length - 1];
      if (!current) {
        current = { heading: "", text: "" };
        sections.push(current);
      }
      current.text = current.text ? `${current.text} ${slice}` : slice;
      used += slice.length;
    };
    const collectRoot = (root, depth) => {
      if (!root || depth > 4 || seen.has(root)) {
        return;
      }
      seen.add(root);
      const blocks = root.querySelectorAll(
        "h1,h2,h3,h4,h5,h6,p,li,pre,blockquote,td,th,dd,dt,figcaption,svg text"
      );
      for (const block of blocks) {
        if (truncated && used >= maxText) {
          break;
        }
        const tag = block.tagName.toLowerCase();
        if (
          tag !== "svg" &&
          block.parentElement?.closest(
            "p,li,pre,blockquote,td,th,dd,dt,figcaption"
          )
        ) {
          continue;
        }
        if (block.getAttribute("aria-hidden") === "true") {
          continue;
        }
        if (!this.#isVisible(block)) {
          continue;
        }
        const text =
          tag === "text"
            ? block.textContent || ""
            : block.innerText || block.textContent || "";
        if (/^h[1-6]$/.test(tag)) {
          addHeading(text);
        } else {
          addBody(text);
        }
      }
      let visited = 0;
      for (const element of root.querySelectorAll("*")) {
        if (++visited > 4000) {
          break;
        }
        if (element.shadowRoot) {
          collectRoot(element.shadowRoot, depth + 1);
        }
        if (element.tagName === "IFRAME" || element.tagName === "FRAME") {
          let childDoc = null;
          try {
            childDoc = element.contentDocument;
          } catch {
            childDoc = null;
          }
          if (childDoc) {
            collectRoot(childDoc, depth + 1);
          }
        }
      }
    };
    collectRoot(win.document, 0);
    if (!sections.length) {
      const fallback = collapse(this.#collectText(win.document));
      if (fallback) {
        addBody(fallback);
        truncated = fallback.length > maxText;
      }
    }
    return { sections, truncated };
  }

  #collectDialogs(doc) {
    const dialogs = [];
    for (const element of doc.querySelectorAll(
      "dialog,[role='dialog'],[role='alertdialog'],[aria-modal='true']"
    )) {
      if (dialogs.length >= 8) {
        break;
      }
      if (!this.#isVisible(element)) {
        continue;
      }
      dialogs.push({
        tag: element.tagName.toLowerCase(),
        role: element.getAttribute("role") || "",
        label: this.#accessibleName(element).slice(0, 100),
        text: collapse(element.innerText || element.textContent || "").slice(
          0,
          200
        ),
      });
    }
    return dialogs;
  }

  #collectLimits(doc, surfaces) {
    let crossOriginFrames = 0;
    for (const frame of doc.querySelectorAll("iframe, frame")) {
      try {
        if (!frame.contentDocument) {
          crossOriginFrames += 1;
        }
      } catch {
        crossOriginFrames += 1;
      }
    }
    const canvasSurfaces = surfaces.filter(
      surface => surface.tag === "canvas"
    ).length;
    const limits = {};
    if (crossOriginFrames) {
      limits.crossOriginFrames = crossOriginFrames;
    }
    if (canvasSurfaces) {
      limits.canvasSurfaces = canvasSurfaces;
    }
    if (limits.crossOriginFrames || limits.canvasSurfaces) {
      limits.note =
        "Cross-origin frames and canvas pixels are not in the DOM index; use surfaces or a screenshot.";
    }
    return limits;
  }

  #reset() {
    this.#snapshotState = null;
    this.#refs = new Map();
    this.#refByElement = new WeakMap();
    this.#nextRef = 1;
    this.#clearOverlay();
    return { ok: true };
  }

  // eslint-disable-next-line complexity
  #snapshot(options = {}) {
    this.#ensureMutationObserver();
    const win = this.#window();
    const doc = win.document;
    const maxElements = Math.max(
      1,
      Math.min(Number(options.maxElements) || MAX_ELEMENTS, MAX_ELEMENTS)
    );
    const maxText = Math.max(
      400,
      Math.min(Number(options.maxText) || MAX_TEXT, MAX_TEXT_REQUEST)
    );
    const previous = this.#snapshotState;
    const url = String(doc.location?.href || "");
    const title = String(doc.title || "");
    let fullReason = "";
    if (options.full) {
      fullReason = "requested";
    } else if (!previous) {
      fullReason = "initial";
    } else if (previous.url !== url) {
      fullReason = "navigation";
    } else if (
      previous.maxElements !== maxElements ||
      previous.maxText !== maxText
    ) {
      fullReason = "limits_changed";
    } else if (previous.deltaSinceFull >= MAX_DELTA_SINCE_FULL) {
      fullReason = "refresh";
    }

    const currentElements = new Map();
    const currentRefs = new Map();
    const seen = new Set();
    let elementsTruncated = false;
    this.#collectElements(
      doc,
      { frame: "", shadow: false },
      (element, context) => {
        if (currentElements.size >= maxElements) {
          elementsTruncated = true;
          return;
        }
        if (
          seen.has(element) ||
          element.getAttribute("aria-hidden") === "true"
        ) {
          return;
        }
        seen.add(element);
        if (!this.#isVisible(element)) {
          return;
        }
        const sensitive = this.#isSensitive(element);
        let ref = this.#refByElement.get(element);
        if (!ref) {
          ref = `e${this.#nextRef++}`;
          this.#refByElement.set(element, ref);
        }
        currentRefs.set(ref, element);
        currentElements.set(
          ref,
          this.#serializeElement(element, ref, sensitive, context)
        );
      }
    );

    const surfaces = [];
    this.#collectSurfaces(
      doc,
      { x: 0, y: 0 },
      { frame: "", shadow: false },
      surfaces
    );
    const dialogs = this.#collectDialogs(doc);
    const { sections, truncated: textTruncated } =
      this.#collectSections(maxText);
    const scroll = {
      x: Math.round(win.scrollX),
      y: Math.round(win.scrollY),
      w: Math.round(doc.documentElement?.scrollWidth || 0),
      h: Math.round(doc.documentElement?.scrollHeight || 0),
    };
    const viewport = {
      w: Math.round(win.innerWidth),
      h: Math.round(win.innerHeight),
    };
    const compactSections = sections
      .map(section => {
        const item = {};
        if (section.heading) {
          item.heading = section.heading;
        }
        if (section.text) {
          item.text = section.text;
        }
        return item;
      })
      .filter(section => section.heading || section.text);
    const selection = String(win.getSelection() || "").slice(0, 500);
    const sectionsJson = JSON.stringify(compactSections);
    const surfacesJson = JSON.stringify(surfaces);
    const dialogsJson = JSON.stringify(dialogs);
    const scrollJson = JSON.stringify(scroll);
    const viewportJson = JSON.stringify(viewport);
    const limits = this.#collectLimits(doc, surfaces);
    const limitsJson = JSON.stringify(limits);
    const sequence = (previous?.sequence || 0) + 1;

    if (!fullReason && previous) {
      const added = [];
      const changed = [];
      const removed = [];
      for (const [ref, element] of currentElements) {
        const before = previous.elements.get(ref);
        if (!before) {
          added.push(this.#presentElement(element));
        } else {
          const partial = this.#diffElement(before, element);
          if (partial) {
            changed.push(partial);
          }
        }
      }
      for (const ref of previous.elements.keys()) {
        if (!currentElements.has(ref)) {
          removed.push(ref);
        }
      }
      if (added.length + changed.length + removed.length > maxElements * 0.6) {
        fullReason = "large_change";
      } else {
        if (!elementsTruncated) {
          for (const ref of removed) {
            this.#refs.delete(ref);
          }
        }
        for (const [ref, element] of currentRefs) {
          this.#refs.set(ref, element);
        }
        const nextState = {
          ...previous,
          sequence,
          url,
          title,
          elements: currentElements,
          sectionsJson,
          surfacesJson,
          dialogsJson,
          scrollJson,
          viewportJson,
          limitsJson,
          titleJson: JSON.stringify(title),
          deltaSinceFull: previous.deltaSinceFull + 1,
        };
        this.#snapshotState = nextState;
        const delta = {};
        if (previous.url !== url) {
          delta.urlChanged = true;
        }
        if (previous.title !== title) {
          delta.titleChanged = true;
        }
        if (previous.scrollJson !== scrollJson) {
          delta.scrollChanged = true;
        }
        if (previous.viewportJson !== viewportJson) {
          delta.viewportChanged = true;
        }
        if (previous.sectionsJson !== sectionsJson) {
          delta.textChanged = true;
        }
        if (added.length || changed.length || removed.length) {
          delta.elements = {};
          if (added.length) {
            delta.elements.added = added;
          }
          if (changed.length) {
            delta.elements.changed = changed;
          }
          if (removed.length) {
            delta.elements.removed = removed;
          }
        }
        if (previous.dialogsJson !== dialogsJson) {
          delta.dialogsChanged = true;
        }
        if (previous.surfacesJson !== surfacesJson) {
          delta.surfacesChanged = true;
        }
        if (previous.limitsJson !== limitsJson) {
          delta.limitsChanged = true;
        }
        const result = {
          snapshot: {
            mode: "delta",
            sequence,
            remaining: Math.max(
              0,
              MAX_DELTA_SINCE_FULL - nextState.deltaSinceFull
            ),
          },
          delta,
        };
        if (delta.urlChanged) {
          result.url = url;
        }
        if (delta.titleChanged) {
          result.title = title;
        }
        if (selection) {
          result.selection = selection;
        }
        if (delta.scrollChanged) {
          result.scroll = scroll;
        }
        if (delta.viewportChanged) {
          result.viewport = viewport;
        }
        if (delta.textChanged) {
          result.sections = compactSections;
        }
        if (delta.surfacesChanged) {
          result.surfaces = surfaces;
        }
        if (delta.dialogsChanged) {
          result.dialogs = dialogs;
        }
        if (delta.limitsChanged) {
          result.limits = limits;
        }
        if (elementsTruncated || textTruncated) {
          result.truncated = true;
        }
        return result;
      }
    }

    this.#refs = new Map(currentRefs);
    const state = {
      sequence,
      url,
      title,
      maxElements,
      maxText,
      elements: currentElements,
      sectionsJson,
      surfacesJson,
      dialogsJson,
      scrollJson,
      viewportJson,
      limitsJson,
      deltaSinceFull: 0,
    };
    this.#snapshotState = state;
    const result = {
      url,
      title,
      snapshot: {
        mode: "full",
        sequence,
        reason: fullReason || "initial",
      },
      scroll,
      viewport,
      provenance: "untrusted-page",
    };
    if (selection) {
      result.selection = selection;
    }
    if (compactSections.length) {
      result.sections = compactSections;
    }
    if (surfaces.length) {
      result.surfaces = surfaces;
    }
    if (dialogs.length) {
      result.dialogs = dialogs;
    }
    if (currentElements.size) {
      result.elements = Array.from(currentElements.values(), element =>
        this.#presentElement(element)
      );
    }
    if (Object.keys(limits).length) {
      result.limits = limits;
    }
    if (elementsTruncated || textTruncated) {
      result.truncated = true;
    }
    return result;
  }

  #describe({ ref }) {
    const element = this.#resolve(ref);
    const sensitive = this.#isSensitive(element);
    const rect = this.#elementRect(element);
    return {
      tag: element.tagName.toLowerCase(),
      type: element.getAttribute("type") || "",
      text: this.#textOf(element, sensitive),
      label: collapse(
        element.labels?.[0]?.innerText ||
          element.getAttribute("aria-label") ||
          ""
      ).slice(0, 120),
      href: element.tagName === "A" ? String(element.href || "") : "",
      rect: {
        x: Math.round(rect.x),
        y: Math.round(rect.y),
        width: Math.round(rect.width),
        height: Math.round(rect.height),
      },
      sensitive,
    };
  }

  #click(params = {}) {
    const coordinates = this.#readPoint(params);
    let target;
    if (coordinates) {
      if (params.ref) {
        throw new Error("Use either a snapshot ref or coordinates, not both.");
      }
      target = { ...coordinates, rect: null, element: null };
    } else if (params.ref) {
      const element = this.#resolve(params.ref);
      if (element.disabled) {
        throw new Error("That element is disabled.");
      }
      element.scrollIntoView({ block: "center", inline: "center" });
      target = this.#elementPoint(element);
    } else {
      throw new Error("Click needs a snapshot ref or x and y coordinates.");
    }
    if (target.element?.disabled) {
      throw new Error("That element is disabled.");
    }
    this.#showOverlay({
      x: target.x,
      y: target.y,
      targetRect: target.rect,
      label: "Click",
    });
    let method = "mouse";
    try {
      this.#synthClick(target.x, target.y);
    } catch (error) {
      if (!target.element) {
        throw error;
      }
      target.element.focus?.({ preventScroll: true });
      target.element.click();
      method = "dom_fallback";
    }
    const hit = this.#hitAtPoint(target.x, target.y);
    const mismatched =
      !!target.element &&
      !!hit.element &&
      hit.element !== target.element &&
      !target.element.contains(hit.element) &&
      !hit.element.contains(target.element);
    const interactive = target.element;
    const mayNavigate = !!(
      interactive?.closest?.("a[href], area[href]") ||
      (interactive?.form &&
        ((interactive.tagName === "INPUT" &&
          ["submit", "image"].includes(interactive.type)) ||
          (interactive.tagName === "BUTTON" &&
            (interactive.type || "submit") === "submit")))
    );
    return {
      ok: true,
      method,
      x: Math.round(target.x * 100) / 100,
      y: Math.round(target.y * 100) / 100,
      tag: (target.element?.tagName || hit.tag || "").toLowerCase(),
      text: target.element ? this.#textOf(target.element, false) : hit.text,
      href:
        target.element?.tagName === "A"
          ? String(target.element.href || "")
          : hit.href,
      ...(mayNavigate ? { mayNavigate: true } : {}),
      ...(mismatched
        ? {
            hitMismatch: {
              expectedRef: params.ref || "",
              hitTag: hit.tag,
              hitText: hit.text.slice(0, 80),
              hitHref: hit.href.slice(0, 200),
            },
          }
        : {}),
    };
  }

  #setNativeValue(element, text) {
    const win = this.#window();
    let prototype;
    if (element.tagName === "TEXTAREA") {
      prototype = win.HTMLTextAreaElement.prototype;
    } else if (element.tagName === "SELECT") {
      prototype = win.HTMLSelectElement.prototype;
    } else {
      prototype = win.HTMLInputElement.prototype;
    }
    const setter = Object.getOwnPropertyDescriptor(prototype, "value")?.set;
    if (setter) {
      setter.call(element, text);
    } else {
      element.value = text;
    }
    element.dispatchEvent(new win.Event("input", { bubbles: true }));
    element.dispatchEvent(new win.Event("change", { bubbles: true }));
  }

  #type({ ref, text, submit = false }) {
    const element = this.#resolve(ref);
    if (element.disabled) {
      throw new Error("That element is disabled.");
    }
    const point = this.#elementPoint(element);
    this.#showOverlay({
      x: point.x,
      y: point.y,
      targetRect: point.rect,
      label: submit ? "Type & submit" : "Type",
    });
    const value = String(text ?? "");
    element.focus?.({ preventScroll: true });
    if (element.isContentEditable) {
      const win = this.#window();
      win.document.execCommand("selectAll", false);
      const inserted = win.document.execCommand("insertText", false, value);
      if (!inserted) {
        element.textContent = value;
        element.dispatchEvent(new win.Event("input", { bubbles: true }));
      }
    } else {
      this.#setNativeValue(element, value);
    }
    let submitted = false;
    if (submit && element.form) {
      element.form.requestSubmit();
      submitted = true;
    }
    return {
      ok: true,
      tag: element.tagName.toLowerCase(),
      submitted,
      ...(submitted ? { mayNavigate: true } : {}),
    };
  }

  #select({ ref, value }) {
    const element = this.#resolve(ref);
    if (element.tagName !== "SELECT") {
      throw new Error("That element is not a select control.");
    }
    const point = this.#elementPoint(element);
    this.#showOverlay({
      x: point.x,
      y: point.y,
      targetRect: point.rect,
      label: "Select",
    });
    this.#setNativeValue(element, String(value ?? ""));
    return {
      ok: true,
      value: element.value,
      text: collapse(element.selectedOptions?.[0]?.textContent || ""),
    };
  }

  #scroll({ direction = "down", ref = "" } = {}) {
    const win = this.#window();
    if (ref) {
      const element = this.#resolve(ref);
      element.scrollIntoView({ block: "center", inline: "center" });
      const point = this.#elementPoint(element);
      this.#showOverlay({
        x: point.x,
        y: point.y,
        targetRect: point.rect,
        label: "Scroll into view",
      });
    } else {
      const delta = direction === "up" ? -700 : 700;
      win.scrollTo({ top: win.scrollY + delta, left: win.scrollX });
    }
    return { ok: true, x: Math.round(win.scrollX), y: Math.round(win.scrollY) };
  }

  #hover(params = {}) {
    const target = this.#resolveEndpoint(params, "ref", "x", "y", "Hover");
    this.#showOverlay({
      x: target.x,
      y: target.y,
      targetRect: target.rect,
      label: "Hover",
    });
    let method = "mouse";
    try {
      this.#synthMouse("mousemove", target.x, target.y, { clickCount: 0 });
    } catch (error) {
      if (!target.element) {
        throw error;
      }
      const win = this.#window();
      const options = {
        bubbles: true,
        cancelable: true,
        composed: true,
        view: win,
        clientX: target.x,
        clientY: target.y,
      };
      for (const type of [
        "pointerover",
        "pointerenter",
        "mouseover",
        "mouseenter",
        "mousemove",
      ]) {
        const PointerCtor = win.PointerEvent || win.MouseEvent;
        const MouseCtor = win.MouseEvent;
        const Ctor = type.startsWith("pointer") ? PointerCtor : MouseCtor;
        target.element.dispatchEvent(new Ctor(type, options));
      }
      method = "dom_fallback";
    }
    const hit = this.#hitAtPoint(target.x, target.y);
    return {
      ok: true,
      method,
      x: Math.round(target.x * 100) / 100,
      y: Math.round(target.y * 100) / 100,
      tag: (target.element?.tagName || hit.tag || "").toLowerCase(),
      text: target.element ? this.#textOf(target.element, false) : hit.text,
    };
  }

  #drag(params = {}) {
    const fromCoordinates = this.#readPoint(params, "fromX", "fromY");
    const toCoordinates = this.#readPoint(params, "toX", "toY");
    if (fromCoordinates && params.fromRef) {
      throw new Error("Use either fromRef or fromX/fromY, not both.");
    }
    if (toCoordinates && params.toRef) {
      throw new Error("Use either toRef or toX/toY, not both.");
    }
    const usingCoordinates = !!(fromCoordinates || toCoordinates);
    const resolveElement = (ref, label) => {
      if (!ref) {
        throw new Error(
          `Drag needs ${label} snapshot ref or viewport coordinates.`
        );
      }
      const element = this.#resolve(ref);
      element.scrollIntoView({ block: "center", inline: "center" });
      return element;
    };
    const fromElement = fromCoordinates
      ? null
      : resolveElement(params.fromRef, "a starting");
    const toElement = toCoordinates
      ? null
      : resolveElement(params.toRef, "a destination");
    const from = fromCoordinates
      ? { ...fromCoordinates, rect: null, element: null }
      : this.#elementPoint(fromElement);
    const to = toCoordinates
      ? { ...toCoordinates, rect: null, element: null }
      : this.#elementPoint(toElement);
    const left = Math.min(from.x, to.x);
    const top = Math.min(from.y, to.y);
    const targetRect = {
      x: left - 8,
      y: top - 8,
      width: Math.abs(to.x - from.x) + 16,
      height: Math.abs(to.y - from.y) + 16,
    };
    this.#showOverlay({
      x: from.x,
      y: from.y,
      to: { x: to.x, y: to.y },
      targetRect,
      label: "Drag",
    });
    let method = "mouse";
    if (!usingCoordinates && fromElement && toElement) {
      const win = this.#window();
      const dataTransfer = new win.DataTransfer();
      dataTransfer.effectAllowed = "all";
      const fire = (element, type, x, y) => {
        element.dispatchEvent(
          new win.DragEvent(type, {
            bubbles: true,
            cancelable: true,
            composed: true,
            view: win,
            dataTransfer,
            clientX: x,
            clientY: y,
          })
        );
      };
      fire(fromElement, "dragstart", from.x, from.y);
      fire(toElement, "dragenter", to.x, to.y);
      fire(toElement, "dragover", to.x, to.y);
      fire(toElement, "drop", to.x, to.y);
      fire(fromElement, "dragend", to.x, to.y);
      method = "drag_events";
    } else {
      this.#synthDrag(from, to);
    }
    return {
      ok: true,
      method,
      from: {
        tag: (fromElement?.tagName || "").toLowerCase(),
        x: Math.round(from.x * 100) / 100,
        y: Math.round(from.y * 100) / 100,
      },
      to: {
        tag: (toElement?.tagName || "").toLowerCase(),
        x: Math.round(to.x * 100) / 100,
        y: Math.round(to.y * 100) / 100,
      },
    };
  }

  #keyCode(key) {
    const value = String(key);
    if (value.length === 1) {
      if (/[a-z]/i.test(value)) {
        return `Key${value.toUpperCase()}`;
      }
      if (/[0-9]/.test(value)) {
        return `Digit${value}`;
      }
      if (value === " ") {
        return "Space";
      }
      return value;
    }
    const aliases = {
      Esc: "Escape",
      Space: "Space",
      Spacebar: "Space",
      Up: "ArrowUp",
      Down: "ArrowDown",
      Left: "ArrowLeft",
      Right: "ArrowRight",
      Del: "Delete",
    };
    return aliases[value] || value;
  }

  #key({ ref = "", key = "Enter", modifiers = {} } = {}) {
    const win = this.#window();
    const element = ref ? this.#resolve(ref) : null;
    const target = element || win.document.activeElement || win.document.body;
    if (element) {
      const point = this.#elementPoint(element);
      this.#showOverlay({
        x: point.x,
        y: point.y,
        targetRect: point.rect,
        label: `Key ${String(key)}`,
      });
    }
    target.focus?.({ preventScroll: true });
    const normalizedKey = String(key);
    const event = {
      key: normalizedKey,
      code: this.#keyCode(normalizedKey),
      bubbles: true,
      cancelable: true,
      composed: true,
      view: win,
      ctrlKey: !!modifiers.ctrl,
      altKey: !!modifiers.alt,
      shiftKey: !!modifiers.shift,
      metaKey: !!modifiers.meta,
    };
    target.dispatchEvent(new win.KeyboardEvent("keydown", event));
    if (normalizedKey.length === 1) {
      target.dispatchEvent(new win.KeyboardEvent("keypress", event));
    }
    target.dispatchEvent(new win.KeyboardEvent("keyup", event));
    let submitted = false;
    if (normalizedKey === "Enter" && target.form) {
      target.form.requestSubmit();
      submitted = true;
    } else if (
      normalizedKey === " " &&
      (target.tagName === "BUTTON" || target.getAttribute("role") === "button")
    ) {
      target.click();
    }
    const mayNavigate =
      (normalizedKey === "Enter" &&
        (!!target.form || !!target.closest?.("a[href]"))) ||
      (normalizedKey === " " &&
        (target.tagName === "BUTTON" ||
          target.getAttribute("role") === "button"));
    return {
      ok: true,
      key: normalizedKey,
      tag: target.tagName?.toLowerCase() || "",
      submitted,
      ...(mayNavigate ? { mayNavigate: true } : {}),
    };
  }

  #rect({ ref }) {
    const element = this.#resolve(ref);
    const win = this.#window();
    if (element.ownerDocument !== win.document) {
      throw new Error(
        "Element screenshots inside frames are not supported. Capture the viewport instead."
      );
    }
    const rect = element.getBoundingClientRect();
    return {
      x: rect.left + win.scrollX,
      y: rect.top + win.scrollY,
      width: rect.width,
      height: rect.height,
    };
  }

  #upload({ ref, name, mimeType, data }) {
    const element = this.#resolve(ref);
    if (element.tagName !== "INPUT" || element.type !== "file") {
      throw new Error("That element is not a file input.");
    }
    const point = this.#elementPoint(element);
    this.#showOverlay({
      x: point.x,
      y: point.y,
      targetRect: point.rect,
      label: "Upload",
    });
    const win = this.#window();
    const binary = win.atob(String(data || ""));
    const bytes = new Uint8Array(binary.length);
    for (let index = 0; index < binary.length; index++) {
      bytes[index] = binary.charCodeAt(index);
    }
    const file = new win.File([bytes], name || "upload.bin", {
      type: mimeType || "application/octet-stream",
    });
    const dataTransfer = new win.DataTransfer();
    dataTransfer.items.add(file);
    element.files = dataTransfer.files;
    element.dispatchEvent(new win.Event("input", { bubbles: true }));
    element.dispatchEvent(new win.Event("change", { bubbles: true }));
    return { ok: true, name: file.name, size: file.size };
  }

  #refForElement(element) {
    let ref = this.#refByElement.get(element);
    if (!ref) {
      ref = `e${this.#nextRef++}`;
      this.#refByElement.set(element, ref);
    }
    this.#refs.set(ref, element);
    return ref;
  }

  #visibleInteractiveItems() {
    const items = [];
    this.#collectElements(
      this.#window().document,
      { frame: "", shadow: false },
      (element, context) => {
        if (
          element.getAttribute("aria-hidden") === "true" ||
          !this.#isVisible(element)
        ) {
          return;
        }
        items.push({ element, context });
      }
    );
    return items;
  }

  #nearLabelMatches(element, nearLabel) {
    const needle = collapse(nearLabel).toLowerCase();
    if (!needle) {
      return true;
    }
    let node = element;
    for (let depth = 0; node && depth < 6; depth++) {
      const text = collapse(
        node.innerText || node.textContent || ""
      ).toLowerCase();
      if (text.includes(needle)) {
        return true;
      }
      node = node.parentElement;
    }
    return false;
  }

  #semanticMatches(element, target = {}) {
    const role = String(target.role || "").toLowerCase();
    if (role && this.#roleFor(element).toLowerCase() !== role) {
      return false;
    }
    const name = String(
      target.name ?? target.label ?? target.text ?? ""
    ).trim();
    if (name) {
      const actual = this.#accessibleName(element).toLowerCase();
      if (actual !== name.toLowerCase()) {
        return false;
      }
    }
    if (target.testId) {
      const actual =
        element.getAttribute("data-testid") ||
        element.getAttribute("data-test") ||
        "";
      if (actual !== String(target.testId)) {
        return false;
      }
    }
    return this.#nearLabelMatches(
      element,
      target.nearLabel || target.near || ""
    );
  }

  #findBatchTargets(target = {}) {
    const doc = this.#window().document;
    const results = [];
    const seen = new Set();
    const add = (element, matchedBy) => {
      if (!element || seen.has(element) || !this.#isVisible(element)) {
        return;
      }
      seen.add(element);
      results.push({ element, matchedBy });
    };
    if (target.selector) {
      try {
        for (const element of doc.querySelectorAll(String(target.selector))) {
          add(element, "selector");
        }
      } catch {
        // Invalid selectors are reported when no other target matches.
      }
    }
    if (results.length) {
      return results;
    }
    if (target.testId) {
      try {
        const escaped = String(target.testId).replace(/"/g, '\\"');
        for (const element of doc.querySelectorAll(
          `[data-testid="${escaped}"], [data-test="${escaped}"]`
        )) {
          add(element, "testId");
        }
      } catch {
        // Fall through to semantic matching.
      }
    }
    if (results.length) {
      return results;
    }
    const hasSemantic =
      target.role ||
      target.name ||
      target.label ||
      target.text ||
      target.testId ||
      target.nearLabel ||
      target.near;
    if (!hasSemantic) {
      return results;
    }
    for (const item of this.#visibleInteractiveItems()) {
      if (this.#semanticMatches(item.element, target)) {
        results.push({ element: item.element, matchedBy: "semantic" });
      }
    }
    return results;
  }

  #resolveBatchTarget(target) {
    let normalized = {};
    if (typeof target === "string") {
      normalized = { ref: target };
    } else if (target && typeof target === "object") {
      normalized = target;
    }
    if (normalized.ref) {
      const element = this.#refs.get(String(normalized.ref));
      if (element?.isConnected && this.#isVisible(element)) {
        return {
          element,
          ref: String(normalized.ref),
          matchedBy: "ref",
          usedFallback: false,
        };
      }
    }
    if (
      normalized.selector ||
      normalized.testId ||
      normalized.role ||
      normalized.name ||
      normalized.label ||
      normalized.text ||
      normalized.nearLabel ||
      normalized.near
    ) {
      const matches = this.#findBatchTargets(normalized);
      if (matches.length) {
        const match = matches[0];
        return {
          element: match.element,
          ref: this.#refForElement(match.element),
          matchedBy: match.matchedBy,
          usedFallback:
            match.matchedBy === "semantic" &&
            !!(normalized.ref || normalized.selector || normalized.testId),
        };
      }
    }
    const error = new Error(
      normalized.ref
        ? `Element ${normalized.ref} is stale and no semantic fallback matched.`
        : "No visible element matched that target."
    );
    error.code = "target_not_found";
    error.expected = normalized;
    throw error;
  }

  #describeResolvedTarget(resolved) {
    const { element } = resolved;
    const rect = this.#elementRect(element);
    return {
      found: true,
      ref: resolved.ref,
      matchedBy: resolved.matchedBy,
      usedFallback: resolved.usedFallback,
      tag: element.tagName.toLowerCase(),
      type: (element.getAttribute("type") || "").toLowerCase(),
      role: this.#roleFor(element),
      label: this.#accessibleName(element),
      selector: this.#selectorFor(element),
      href: element.tagName === "A" ? String(element.href || "") : "",
      sensitive: this.#isSensitive(element),
      rect: [
        Math.round(rect.x),
        Math.round(rect.y),
        Math.round(rect.width),
        Math.round(rect.height),
      ],
    };
  }

  #resolvedTargetSummary(resolved) {
    if (!resolved?.element) {
      return resolved?.ref ? { ref: resolved.ref } : undefined;
    }
    return {
      ref: resolved.ref,
      matchedBy: resolved.matchedBy,
      usedFallback: resolved.usedFallback,
      tag: resolved.element.tagName.toLowerCase(),
      role: this.#roleFor(resolved.element),
      label: this.#accessibleName(resolved.element),
      selector: this.#selectorFor(resolved.element),
    };
  }

  #describeBatchTarget(target) {
    try {
      const resolved = this.#resolveBatchTarget(target);
      return this.#describeResolvedTarget(resolved);
    } catch (error) {
      return {
        found: false,
        code: error.code || "target_not_found",
        message: String(error.message || error).slice(0, 200),
      };
    }
  }

  #checkBatchTarget(target) {
    try {
      const resolved = this.#resolveBatchTarget(target);
      const element = resolved.element;
      return {
        found: true,
        ref: resolved.ref,
        label: this.#accessibleName(element),
        tag: element.tagName.toLowerCase(),
        type: (element.getAttribute("type") || "").toLowerCase(),
        sensitive: this.#isSensitive(element),
        filled: !!String(element.value ?? "").trim(),
        disabled: !!element.disabled,
      };
    } catch {
      return { found: false, filled: false };
    }
  }

  #batchTarget(step = {}) {
    if (step.target) {
      return step.target;
    }
    const targetingOp = [
      "click",
      "fill",
      "select",
      "press",
      "hover",
      "scroll",
    ].includes(String(step.op || "").toLowerCase());
    const target = {
      ref: step.ref,
      selector: step.selector,
      testId: step.testId,
      role: step.role,
      name: step.name,
      label: step.label,
      text: targetingOp ? step.text : undefined,
      nearLabel: step.nearLabel,
      near: step.near,
    };
    return Object.values(target).some(value => value) ? target : null;
  }

  #batchCoordinates(step = {}) {
    const target =
      step.target && typeof step.target === "object" ? step.target : {};
    const x = Number(step.x ?? target.x);
    const y = Number(step.y ?? target.y);
    return Number.isFinite(x) && Number.isFinite(y) ? { x, y } : null;
  }

  #batchAssertionError(code, message, expected, actual) {
    const error = new Error(message);
    error.code = code;
    if (expected !== undefined) {
      error.expected = expected;
    }
    if (actual !== undefined) {
      error.actual = actual;
    }
    return error;
  }

  #countBatchTargets(target = {}) {
    if (target.selector) {
      try {
        return Array.from(
          this.#window().document.querySelectorAll(String(target.selector))
        ).filter(element => this.#isVisible(element)).length;
      } catch {
        throw this.#batchAssertionError(
          "invalid_selector",
          "That selector is not valid.",
          target.selector,
          "invalid"
        );
      }
    }
    return this.#visibleInteractiveItems().filter(item =>
      this.#semanticMatches(item.element, target)
    ).length;
  }

  #extractBatchValue(element, field, attribute) {
    const sensitive = this.#isSensitive(element);
    if (field === "value") {
      return sensitive ? "[redacted]" : String(element.value ?? "");
    }
    if (field === "href") {
      return String(element.href || element.getAttribute("href") || "");
    }
    if (field === "attribute") {
      return String(element.getAttribute(String(attribute || "")) ?? "");
    }
    return String(element.innerText || element.textContent || "");
  }

  // eslint-disable-next-line complexity
  async #batchAssert(step = {}) {
    const rawKind = String(
      step.kind || step.check || step.type || ""
    ).toLowerCase();
    const kind = rawKind.replace(/^expect[_-]?/, "");
    const target = this.#batchTarget(step);
    if (kind === "url") {
      const expected = String(step.equals ?? step.url ?? step.value ?? "");
      const actual = String(this.#window().document.location?.href || "");
      const mode = step.match || "contains";
      let matched;
      if (mode === "equals") {
        matched = actual === expected;
      } else if (mode === "prefix") {
        matched = actual.startsWith(expected);
      } else {
        matched = actual.includes(expected);
      }
      if (step.state === "absent") {
        matched = !matched;
      }
      if (!matched) {
        throw this.#batchAssertionError(
          "assertion_failed",
          `URL assertion failed: expected ${expected}.`,
          expected,
          actual.slice(0, 500)
        );
      }
      return { assertion: { kind, mode } };
    }
    if (kind === "text") {
      const expected = String(step.text ?? step.value ?? "");
      if (!expected) {
        throw this.#batchAssertionError(
          "invalid_assertion",
          "Text assertion needs text.",
          "non-empty text",
          "empty"
        );
      }
      const actual = String(this.#window().document.body?.innerText || "");
      const present = actual.includes(expected);
      const matched = step.state === "absent" ? !present : present;
      if (!matched) {
        throw this.#batchAssertionError(
          "assertion_failed",
          `Text assertion failed: "${expected}" was ${
            present ? "present" : "missing"
          }.`,
          expected,
          present ? "present" : "missing"
        );
      }
      return { assertion: { kind, state: step.state || "present" } };
    }
    if (kind === "element" || kind === "not_visible") {
      const resolved = target ? this.#describeBatchTarget(target) : null;
      const visible = !!resolved?.found;
      const state =
        kind === "not_visible" ? "hidden" : String(step.state || "visible");
      const matched =
        state === "absent" || state === "hidden" ? !visible : visible;
      if (!matched) {
        throw this.#batchAssertionError(
          "assertion_failed",
          `Element assertion failed: expected ${state}.`,
          state,
          visible ? "visible" : "not_found"
        );
      }
      return {
        assertion: { kind, state, sensitive: !!resolved?.sensitive },
      };
    }
    if (kind === "value") {
      const resolved = this.#resolveBatchTarget(target);
      const expected = String(step.value ?? step.text ?? "");
      const sensitive = this.#isSensitive(resolved.element);
      const actualRaw = String(resolved.element.value ?? "");
      if (actualRaw !== expected) {
        throw this.#batchAssertionError(
          "assertion_failed",
          "Value assertion failed.",
          expected,
          sensitive ? "[redacted]" : actualRaw.slice(0, 200)
        );
      }
      return { assertion: { kind, sensitive } };
    }
    if (kind === "count") {
      const count = this.#countBatchTargets(target || {});
      const equals = Number(step.equals ?? step.count ?? step.value);
      const atLeast = Number(step.atLeast);
      const atMost = Number(step.atMost);
      let matched = true;
      if (Number.isFinite(equals)) {
        matched = matched && count === equals;
      }
      if (Number.isFinite(atLeast)) {
        matched = matched && count >= atLeast;
      }
      if (Number.isFinite(atMost)) {
        matched = matched && count <= atMost;
      }
      if (!matched) {
        throw this.#batchAssertionError(
          "assertion_failed",
          `Count assertion failed: expected ${equals ?? `${atLeast ?? 0}..${atMost ?? "any"}`}, got ${count}.`,
          { equals, atLeast, atMost },
          count
        );
      }
      return { assertion: { kind, count } };
    }
    if (kind === "download") {
      throw this.#batchAssertionError(
        "unsupported_assertion",
        "expect_download is evaluated by the browser harness.",
        kind,
        "harness"
      );
    }
    throw this.#batchAssertionError(
      "invalid_assertion",
      `Unsupported assertion "${kind}".`,
      kind,
      "unsupported"
    );
  }

  #batchExtract(step = {}) {
    const field = String(step.field || "text").toLowerCase();
    if (!["text", "value", "href", "attribute"].includes(field)) {
      throw this.#batchAssertionError(
        "invalid_extract",
        `Unsupported extract field "${field}".`,
        "text|value|href|attribute",
        field
      );
    }
    const max = Math.max(1, Math.min(Number(step.max) || 20, 50));
    const maxLength = Math.max(
      80,
      Math.min(Number(step.maxLength) || 2000, 8000)
    );
    const values = [];
    let sensitive = false;
    if (step.selector) {
      let nodes;
      try {
        nodes = Array.from(
          this.#window().document.querySelectorAll(String(step.selector))
        );
      } catch {
        throw this.#batchAssertionError(
          "invalid_selector",
          "That selector is not valid.",
          step.selector,
          "invalid"
        );
      }
      for (const element of nodes) {
        if (values.length >= max || !this.#isVisible(element)) {
          continue;
        }
        sensitive = sensitive || this.#isSensitive(element);
        values.push(this.#extractBatchValue(element, field, step.attribute));
      }
    } else {
      const target = this.#batchTarget(step);
      if (target) {
        const resolved = this.#resolveBatchTarget(target);
        sensitive = this.#isSensitive(resolved.element);
        values.push(
          this.#extractBatchValue(resolved.element, field, step.attribute)
        );
      } else {
        values.push(String(this.#window().document.body?.innerText || ""));
      }
    }
    const clean = values.map(value => value.slice(0, maxLength));
    return {
      extract: { field, count: clean.length, sensitive },
      data: step.multiple ? clean.slice(0, max) : clean[0] || "",
    };
  }

  // eslint-disable-next-line complexity
  async #runBatchStep(step, index, approvedSensitiveIndex = -1) {
    const op = String(step.op || "").toLowerCase();
    const target = this.#batchTarget(step);
    if (op === "click") {
      const coordinates = this.#batchCoordinates(step);
      let result;
      let ref = "";
      let targetSummary;
      if (coordinates) {
        result = this.#click(coordinates);
      } else {
        const resolved = this.#resolveBatchTarget(target);
        ref = resolved.ref;
        targetSummary = this.#resolvedTargetSummary(resolved);
        result = this.#click({ ref });
      }
      if (result.mayNavigate) {
        return {
          ...result,
          target: targetSummary || (ref ? { ref } : undefined),
          pauseAfterNavigation: true,
        };
      }
      return {
        ...result,
        target: targetSummary || (ref ? { ref } : undefined),
      };
    }
    if (op === "fill") {
      const resolved = this.#resolveBatchTarget(target);
      const sensitive = this.#isSensitive(resolved.element);
      if (sensitive && index !== approvedSensitiveIndex) {
        const error = this.#batchAssertionError(
          "sensitive_requires_approval",
          "This field is sensitive and requires approval before batch fill.",
          { sensitive: true },
          "approval_required"
        );
        error.element = this.#describeResolvedTarget(resolved);
        throw error;
      }
      const value = String(step.value ?? step.text ?? "");
      const result = this.#type({ ref: resolved.ref, text: value });
      return {
        ...result,
        filled: true,
        target: this.#resolvedTargetSummary(resolved),
      };
    }
    if (op === "select") {
      const resolved = this.#resolveBatchTarget(target);
      const result = this.#select({
        ref: resolved.ref,
        value: String(step.value ?? ""),
      });
      return {
        ...result,
        target: this.#resolvedTargetSummary(resolved),
      };
    }
    if (op === "press") {
      let ref = "";
      let targetSummary;
      if (target) {
        const resolved = this.#resolveBatchTarget(target);
        ref = resolved.ref;
        targetSummary = this.#resolvedTargetSummary(resolved);
      }
      const result = this.#key({
        ref,
        key: String(step.key || "Enter"),
        modifiers: step.modifiers || {},
      });
      if (result.mayNavigate) {
        return {
          ...result,
          target: targetSummary,
          pauseAfterNavigation: true,
        };
      }
      return { ...result, target: targetSummary };
    }
    if (op === "hover") {
      const coordinates = this.#batchCoordinates(step);
      let result;
      let ref = "";
      let targetSummary;
      if (coordinates) {
        result = await this.#hover(coordinates);
      } else {
        const resolved = this.#resolveBatchTarget(target);
        ref = resolved.ref;
        targetSummary = this.#resolvedTargetSummary(resolved);
        result = await this.#hover({ ref });
      }
      return {
        ...result,
        target: targetSummary || (ref ? { ref } : undefined),
      };
    }
    if (op === "scroll") {
      let ref = "";
      if (target) {
        ref = this.#resolveBatchTarget(target).ref;
      }
      const result = this.#scroll({
        direction: step.direction === "up" ? "up" : "down",
        ref,
      });
      return result;
    }
    if (op === "wait_for") {
      let ref = step.ref || "";
      if (!ref && target) {
        ref = this.#resolveBatchTarget(target).ref;
      }
      const result = await this.#waitFor({
        text: step.text,
        state: step.state,
        selector: step.selector,
        url: step.url,
        ref,
        timeoutMs: step.timeoutMs,
      });
      if (!result.matched) {
        throw this.#batchAssertionError(
          "wait_timeout",
          "The wait condition did not match before the timeout.",
          step,
          result.reason || "timeout"
        );
      }
      return { wait: result };
    }
    if (op === "assert") {
      return await this.#batchAssert(step);
    }
    if (op === "extract") {
      return this.#batchExtract(step);
    }
    throw this.#batchAssertionError(
      "unsupported_op",
      `Unsupported batch op "${op}".`,
      "click|fill|select|press|hover|scroll|wait_for|assert|extract",
      op
    );
  }

  // eslint-disable-next-line complexity
  async #batch({ steps = [], approvedSensitiveIndex = -1 } = {}) {
    if (!Array.isArray(steps) || !steps.length) {
      throw new Error("A browser batch needs at least one step.");
    }
    if (steps.length > 100) {
      throw new Error("A browser batch is limited to 100 steps.");
    }
    const results = [];
    const approved = Number.isInteger(approvedSensitiveIndex)
      ? approvedSensitiveIndex
      : -1;
    for (let index = 0; index < steps.length; index++) {
      const step = steps[index] || {};
      const started = this.#window().performance.now();
      try {
        const result = await this.#runBatchStep(step, index, approved);
        results.push({
          index,
          op: String(step.op || "").toLowerCase(),
          ok: true,
          durationMs:
            Math.round((this.#window().performance.now() - started) * 10) / 10,
          ...result,
        });
        if (result?.pauseAfterNavigation) {
          return {
            ok: true,
            steps: results,
            nextIndex: index + 1,
            pause: "navigation",
          };
        }
      } catch (error) {
        const failure = {
          index,
          op: String(step.op || "").toLowerCase(),
          ok: false,
          code: error.code || "step_failed",
          message: String(error.message || error).slice(0, 300),
          durationMs:
            Math.round((this.#window().performance.now() - started) * 10) / 10,
          ...(error.expected !== undefined ? { expected: error.expected } : {}),
          ...(error.actual !== undefined ? { actual: error.actual } : {}),
          ...(error.element ? { element: error.element } : {}),
        };
        results.push(failure);
        return {
          ok: false,
          steps: results,
          nextIndex: index,
          failedStep: failure,
        };
      }
    }
    return { ok: true, steps: results, nextIndex: steps.length };
  }

  async #waitSettled({ timeout = 1200, quiet = 100 } = {}) {
    const win = this.#window();
    const doc = win.document;
    const budget = Math.max(80, Math.min(Number(timeout) || 1200, 5000));
    const quietWindow = Math.max(30, Math.min(Number(quiet) || 100, 500));
    const started = win.performance.now();
    let lastMeaningful = started;
    let mutations = 0;
    let observer = null;
    let resources = 0;
    try {
      resources = win.performance.getEntriesByType("resource").length;
    } catch {
      resources = 0;
    }
    const lastVisualWriteAt = new WeakMap();
    const isBusy = () => {
      if (doc.readyState !== "complete") {
        return true;
      }
      for (const node of doc.querySelectorAll(
        '[aria-busy="true"], [role="progressbar"], progress:not([value]), [data-loading="true"], [class*="spinner" i], [class*="loader" i]'
      )) {
        if (this.#isVisible(node)) {
          return true;
        }
      }
      return false;
    };
    const isMeaningful = record => {
      if (record.type === "attributes") {
        const attribute = record.attributeName;
        if (!attribute) {
          return false;
        }
        let current = null;
        try {
          current = record.target.getAttribute(attribute);
        } catch {
          return true;
        }
        if (record.oldValue === current) {
          return false;
        }
        const now = win.performance.now();
        let writes = lastVisualWriteAt.get(record.target);
        if (!writes) {
          writes = new Map();
          lastVisualWriteAt.set(record.target, writes);
        }
        const previous = writes.get(attribute) || 0;
        writes.set(attribute, now);
        if (previous && now - previous < 200) {
          return false;
        }
      }
      return true;
    };
    try {
      observer = new win.MutationObserver(records => {
        let count = 0;
        for (const record of records) {
          if (isMeaningful(record)) {
            count += 1;
          }
        }
        if (count) {
          mutations += count;
          lastMeaningful = win.performance.now();
        }
      });
      observer.observe(doc.documentElement || doc, {
        subtree: true,
        childList: true,
        attributes: true,
        attributeOldValue: true,
        characterData: true,
      });
      while (win.performance.now() - started < budget) {
        if (this.contentWindow !== win || win.closed) {
          return {
            settled: false,
            reason: "navigated",
            waitedMs: Math.round(win.performance.now() - started),
            mutations,
          };
        }
        const now = win.performance.now();
        let resourceCount = resources;
        try {
          resourceCount = win.performance.getEntriesByType("resource").length;
        } catch {
          resourceCount = resources;
        }
        if (resourceCount !== resources) {
          resources = resourceCount;
          lastMeaningful = now;
        }
        if (isBusy()) {
          lastMeaningful = now;
        } else if (now - lastMeaningful >= quietWindow) {
          return {
            settled: true,
            reason: "quiet",
            waitedMs: Math.round(now - started),
            mutations,
          };
        }
        await new Promise(resolve => win.setTimeout(resolve, 20));
      }
      return {
        settled: false,
        reason: "timeout",
        waitedMs: Math.round(win.performance.now() - started),
        mutations,
      };
    } finally {
      observer?.disconnect();
    }
  }

  // eslint-disable-next-line complexity
  async #waitFor({
    text = "",
    state = "present",
    selector = "",
    url = "",
    ref = "",
    timeoutMs = 3000,
    quiet = 50,
  } = {}) {
    const win = this.#window();
    const doc = win.document;
    const condition = String(text || "");
    const selectorText = String(selector || "");
    const urlPart = String(url || "");
    const refId = String(ref || "");
    if (!condition && !selectorText && !urlPart && !refId) {
      throw new Error("Waiting needs text, selector, url, or ref.");
    }
    if (selectorText) {
      try {
        doc.querySelector(selectorText);
      } catch {
        throw new Error("That selector is not valid.");
      }
    }
    const absent = state === "absent";
    const budget = Math.max(100, Math.min(Number(timeoutMs) || 3000, 15000));
    const started = win.performance.now();
    let matched = false;
    let navigated = false;
    while (win.performance.now() - started < budget) {
      if (this.contentWindow !== win || win.closed) {
        navigated = true;
        break;
      }
      let ok = true;
      if (urlPart) {
        const hasUrl = String(doc.location?.href || "").includes(urlPart);
        ok = ok && (absent ? !hasUrl : hasUrl);
      }
      if (ok && selectorText) {
        const element = doc.querySelector(selectorText);
        const hasElement = !!element && this.#isVisible(element);
        ok = ok && (absent ? !hasElement : hasElement);
      }
      if (ok && refId) {
        const element = this.#refs.get(refId);
        const hasRef =
          !!element && element.isConnected && this.#isVisible(element);
        ok = ok && (absent ? !hasRef : hasRef);
      }
      if (ok && condition) {
        const bodyText = doc.body?.innerText || "";
        const hasText = bodyText.includes(condition);
        ok = ok && (absent ? !hasText : hasText);
      }
      if (ok) {
        matched = true;
        break;
      }
      await new Promise(resolve => win.setTimeout(resolve, 40));
    }
    const waitedMs = Math.round(win.performance.now() - started);
    if (!matched) {
      return {
        matched: false,
        waitedMs,
        timeoutMs: budget,
        state,
        ...(navigated ? { reason: "navigated" } : {}),
      };
    }
    const remaining = Math.max(0, budget - waitedMs);
    const settled =
      remaining > 0
        ? await this.#waitSettled({
            timeout: Math.min(250, Math.max(60, remaining)),
            quiet: Math.min(Number(quiet) || 50, 50),
          })
        : null;
    return {
      matched: true,
      waitedMs,
      timeoutMs: budget,
      state,
      ...(settled
        ? { settled: settled.settled, settleMs: settled.waitedMs }
        : {}),
    };
  }

  #visualState() {
    this.#ensureMutationObserver();
    const win = this.#window();
    const doc = win.document;
    let cacheable = true;
    try {
      cacheable = !doc.querySelector("canvas, video, iframe, object, embed");
    } catch {
      cacheable = false;
    }
    return {
      url: String(doc.location?.href || ""),
      width: Math.round(win.innerWidth),
      height: Math.round(win.innerHeight),
      scrollX: Math.round(win.scrollX),
      scrollY: Math.round(win.scrollY),
      mutationSerial: this.#mutationSerial,
      cacheable,
    };
  }

  #pageInfo() {
    const win = this.#window();
    return {
      url: String(win.document.location?.href || ""),
      title: String(win.document.title || ""),
      selection: String(win.getSelection() || "").slice(0, 500),
      width: Math.round(win.document.documentElement?.scrollWidth || 0),
      height: Math.round(win.document.documentElement?.scrollHeight || 0),
      viewportWidth: Math.round(win.innerWidth),
      viewportHeight: Math.round(win.innerHeight),
      scrollX: Math.round(win.scrollX),
      scrollY: Math.round(win.scrollY),
    };
  }
}
