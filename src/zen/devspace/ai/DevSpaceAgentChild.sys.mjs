/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

const MAX_ELEMENTS = 200;
const MAX_TEXT = 6000;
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
      default:
        throw new Error(`Unknown DEVSPACE agent message: ${message.name}`);
    }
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
      elements,
      truncated,
    };
  }

  #serializeElement(element, ref, sensitive, context = {}) {
    const rect = element.getBoundingClientRect();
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
      x: Math.round(rect.left),
      y: Math.round(rect.top),
      width: Math.round(rect.width),
      height: Math.round(rect.height),
    };
  }

  #describe({ ref }) {
    const element = this.#resolve(ref);
    const sensitive = this.#isSensitive(element);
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
      sensitive,
    };
  }

  #click({ ref }) {
    const element = this.#resolve(ref);
    if (element.disabled) {
      throw new Error("That element is disabled.");
    }
    element.scrollIntoView({ block: "center", inline: "center" });
    element.focus?.({ preventScroll: true });
    element.click();
    return {
      ok: true,
      tag: element.tagName.toLowerCase(),
      text: this.#textOf(element, false),
      href: element.tagName === "A" ? String(element.href || "") : "",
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
      this.#resolve(ref).scrollIntoView({ block: "center", inline: "center" });
    } else {
      const delta = direction === "up" ? -700 : 700;
      win.scrollTo({ top: win.scrollY + delta, left: win.scrollX });
    }
    return { ok: true, x: Math.round(win.scrollX), y: Math.round(win.scrollY) };
  }

  #hover({ ref }) {
    const element = this.#resolve(ref);
    const win = this.#window();
    element.scrollIntoView({ block: "center", inline: "center" });
    const rect = element.getBoundingClientRect();
    const options = {
      bubbles: true,
      cancelable: true,
      composed: true,
      view: win,
      clientX: rect.left + rect.width / 2,
      clientY: rect.top + rect.height / 2,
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
      element.dispatchEvent(new Ctor(type, options));
    }
    return {
      ok: true,
      tag: element.tagName.toLowerCase(),
      text: this.#textOf(element, false),
    };
  }

  #drag({ fromRef, toRef }) {
    const from = this.#resolve(fromRef);
    const to = this.#resolve(toRef);
    const win = this.#window();
    from.scrollIntoView({ block: "center", inline: "center" });
    const dataTransfer = new win.DataTransfer();
    dataTransfer.effectAllowed = "all";
    const fromRect = from.getBoundingClientRect();
    const toRect = to.getBoundingClientRect();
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
    const fromX = fromRect.left + fromRect.width / 2;
    const fromY = fromRect.top + fromRect.height / 2;
    const toX = toRect.left + toRect.width / 2;
    const toY = toRect.top + toRect.height / 2;
    fire(from, "dragstart", fromX, fromY);
    fire(to, "dragenter", toX, toY);
    fire(to, "dragover", toX, toY);
    fire(to, "drop", toX, toY);
    fire(from, "dragend", toX, toY);
    return {
      ok: true,
      from: from.tagName.toLowerCase(),
      to: to.tagName.toLowerCase(),
    };
  }

  #key({ ref = "", key = "Enter", modifiers = {} } = {}) {
    const win = this.#window();
    const target =
      (ref && this.#resolve(ref)) ||
      win.document.activeElement ||
      win.document.body;
    target.focus?.({ preventScroll: true });
    const event = {
      key: String(key),
      code: String(key).length === 1 ? `Key${String(key).toUpperCase()}` : key,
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
    if (String(key).length === 1) {
      target.dispatchEvent(new win.KeyboardEvent("keypress", event));
    }
    target.dispatchEvent(new win.KeyboardEvent("keyup", event));
    let submitted = false;
    if (key === "Enter" && target.form) {
      target.form.requestSubmit();
      submitted = true;
    } else if (
      key === " " &&
      (target.tagName === "BUTTON" || target.getAttribute("role") === "button")
    ) {
      target.click();
    }
    return {
      ok: true,
      key: String(key),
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
    };
  }
}
