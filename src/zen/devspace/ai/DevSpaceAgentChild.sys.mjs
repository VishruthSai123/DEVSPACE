/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

const MAX_ELEMENTS = 200;
const MAX_TEXT = 6000;
const MAX_SURFACES = 24;
const MAX_SENSITIVE_RECTS = 200;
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
      case "DevSpace:ClearHighlight":
        this.#clearOverlay();
        return { ok: true };
      default:
        throw new Error(`Unknown DEVSPACE agent message: ${message.name}`);
    }
  }

  didDestroy() {
    this.#clearOverlayTimer();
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
    const view = element.documentGlobal;
    const style = view ? view.getComputedStyle(element) : null;
    if (
      style &&
      (style.display === "none" ||
        style.visibility === "hidden" ||
        style.visibility === "collapse" ||
        style.opacity === "0")
    ) {
      return false;
    }
    if (
      element.checkVisibility &&
      !element.checkVisibility({
        checkOpacity: true,
        checkVisibilityCSS: true,
      })
    ) {
      return false;
    }
    return true;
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

  #tagAtPoint(x, y) {
    const win = this.#window();
    let element = null;
    try {
      element = win.document.elementFromPoint(x, y);
    } catch {
      element = null;
    }
    if (!element) {
      return { tag: "", text: "", href: "" };
    }
    return {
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
      role: element.getAttribute("role") || "",
      label,
      x,
      y,
      width,
      height,
      frame: String(context.frame || "").slice(0, 300),
      shadow: !!context.shadow,
    };
    if (tag === "canvas") {
      surface.pixelWidth = element.width || 0;
      surface.pixelHeight = element.height || 0;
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

  #snapshot(options = {}) {
    const win = this.#window();
    const doc = win.document;
    const maxElements = Math.min(
      Number(options.maxElements) || MAX_ELEMENTS,
      MAX_ELEMENTS
    );
    this.#refs = new Map();
    const seen = new Set();
    const elements = [];
    let index = 0;
    let truncated = false;

    this.#collectElements(
      doc,
      { frame: "", shadow: false },
      (element, context) => {
        if (elements.length >= maxElements) {
          truncated = true;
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
        const ref = `e${++index}`;
        this.#refs.set(ref, element);
        element.setAttribute("data-devspace-ref", ref);
        elements.push(this.#serializeElement(element, ref, sensitive, context));
      }
    );

    const surfaces = [];
    this.#collectSurfaces(
      doc,
      { x: 0, y: 0 },
      { frame: "", shadow: false },
      surfaces
    );

    return {
      url: String(doc.location?.href || ""),
      title: String(doc.title || ""),
      selection: String(win.getSelection() || "").slice(0, 500),
      text: this.#collectText(doc)
        .replace(/[ \t]+/g, " ")
        .replace(/\n{3,}/g, "\n\n")
        .trim()
        .slice(0, MAX_TEXT),
      scroll: {
        x: Math.round(win.scrollX),
        y: Math.round(win.scrollY),
        width: Math.round(doc.documentElement?.scrollWidth || 0),
        height: Math.round(doc.documentElement?.scrollHeight || 0),
        viewportWidth: Math.round(win.innerWidth),
        viewportHeight: Math.round(win.innerHeight),
      },
      viewport: {
        width: Math.round(win.innerWidth),
        height: Math.round(win.innerHeight),
        devicePixelRatio: win.devicePixelRatio || 1,
        coordinateSpace: "viewport-css-px",
      },
      surfaces,
      elements,
      truncated,
    };
  }

  #serializeElement(element, ref, sensitive, context = {}) {
    const rect = this.#elementRect(element);
    const label =
      element.labels?.[0]?.innerText ||
      element.getAttribute("aria-label") ||
      "";
    return {
      ref,
      tag: element.tagName.toLowerCase(),
      role: element.getAttribute("role") || "",
      type: element.getAttribute("type") || "",
      name: element.getAttribute("name") || "",
      label: collapse(label).slice(0, 120),
      text: this.#textOf(element, sensitive),
      placeholder: element.getAttribute("placeholder") || "",
      href:
        element.tagName === "A" && element.href
          ? String(element.href).slice(0, 500)
          : "",
      value: sensitive ? "" : String(element.value ?? "").slice(0, 200),
      files:
        element.tagName === "INPUT" && element.type === "file"
          ? Array.from(element.files || [])
              .map(file => file.name)
              .slice(0, 10)
          : undefined,
      checked:
        element.checked ??
        (element.getAttribute("aria-checked") === "true" || false),
      disabled:
        !!element.disabled || element.getAttribute("aria-disabled") === "true",
      readonly: !!element.readOnly,
      required: !!element.required,
      sensitive,
      shadow: !!context.shadow,
      frame: String(context.frame || "").slice(0, 300),
      x: Math.round(rect.x),
      y: Math.round(rect.y),
      width: Math.round(rect.width),
      height: Math.round(rect.height),
    };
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
    const hit = this.#tagAtPoint(target.x, target.y);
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
    const hit = this.#tagAtPoint(target.x, target.y);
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
    return {
      ok: true,
      key: normalizedKey,
      tag: target.tagName?.toLowerCase() || "",
      submitted,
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
