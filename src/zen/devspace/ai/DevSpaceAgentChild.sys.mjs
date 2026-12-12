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

  #isVisible(win, element) {
    const rect = element.getBoundingClientRect();
    if (rect.width < 1 || rect.height < 1) {
      return false;
    }
    const style = win.getComputedStyle(element);
    if (
      style.display === "none" ||
      style.visibility === "hidden" ||
      style.visibility === "collapse" ||
      style.opacity === "0"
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

    for (const element of doc.querySelectorAll(SELECTOR)) {
      if (elements.length >= maxElements) {
        truncated = true;
        break;
      }
      if (seen.has(element) || element.getAttribute("aria-hidden") === "true") {
        continue;
      }
      seen.add(element);
      if (!this.#isVisible(win, element)) {
        continue;
      }
      const sensitive = this.#isSensitive(element);
      const ref = `e${++index}`;
      this.#refs.set(ref, element);
      element.setAttribute("data-devspace-ref", ref);
      elements.push(this.#serializeElement(element, ref, sensitive));
    }

    return {
      url: String(doc.location?.href || ""),
      title: String(doc.title || ""),
      selection: String(win.getSelection() || "").slice(0, 500),
      text: String(doc.body?.innerText || doc.documentElement?.innerText || "")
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

  #serializeElement(element, ref, sensitive) {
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
      checked:
        element.checked ??
        (element.getAttribute("aria-checked") === "true" || false),
      disabled:
        !!element.disabled || element.getAttribute("aria-disabled") === "true",
      readonly: !!element.readOnly,
      required: !!element.required,
      sensitive,
      x: Math.round(rect.left),
      y: Math.round(rect.top),
      width: Math.round(rect.width),
      height: Math.round(rect.height),
    };
  }

  #describe({ ref }) {
    const element = this.#resolve(ref);
    return {
      tag: element.tagName.toLowerCase(),
      text: this.#textOf(element, this.#isSensitive(element)),
      label: collapse(
        element.labels?.[0]?.innerText ||
          element.getAttribute("aria-label") ||
          ""
      ).slice(0, 120),
      href: element.tagName === "A" ? String(element.href || "") : "",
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

  #pageInfo() {
    const win = this.#window();
    return {
      url: String(win.document.location?.href || ""),
      title: String(win.document.title || ""),
      selection: String(win.getSelection() || "").slice(0, 500),
    };
  }
}
