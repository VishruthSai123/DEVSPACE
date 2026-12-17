/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

const ICONS = {
  mic: "chrome://browser/skin/zen-icons/microphone.svg",
  micBlocked: "chrome://browser/skin/zen-icons/microphone-blocked.svg",
  sparkles: "chrome://browser/skin/zen-icons/sparkles.svg",
  stop: "chrome://browser/skin/zen-icons/media-pause.svg",
};

function make(doc, tag, options = {}) {
  const element = doc.createElement(tag);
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
  if (options.children) {
    for (const child of options.children) {
      if (child) {
        element.append(child);
      }
    }
  }
  return element;
}

function icon(doc, src, className) {
  return make(doc, "img", {
    className,
    attributes: { src, alt: "", "aria-hidden": "true" },
  });
}

export class DevSpaceVoiceHud {
  #window;
  #root;
  #callbacks;
  #element = null;
  #micButton = null;
  #micIcon = null;
  #status = null;
  #partial = null;
  #openButton = null;
  #stopButton = null;
  #waveBars = [];
  #position = null;
  #drag = null;
  #suppressClick = false;
  #resizeHandler = null;
  #layoutFrame = 0;
  #levelFrame = 0;
  #pendingLevel = 0;
  #destroyed = false;

  constructor(window, root, callbacks = {}) {
    this.#window = window;
    this.#root = root;
    this.#callbacks = callbacks;
  }

  mount() {
    if (!this.#root) {
      throw new Error("The voice HUD root is missing.");
    }
    const doc = this.#window.document;
    const wave = make(doc, "div", {
      className: "devspace-voice-wave",
      attributes: { "aria-hidden": "true" },
      children: Array.from({ length: 5 }, () => make(doc, "i")),
    });
    this.#waveBars = Array.from(wave.children);
    this.#micIcon = icon(doc, ICONS.mic, "devspace-voice-icon");
    this.#micButton = make(doc, "button", {
      className: "devspace-voice-mic",
      attributes: {
        type: "button",
        title: "Start voice listening",
        "aria-label": "Start voice listening",
      },
      children: [this.#micIcon],
    });
    this.#status = make(doc, "strong", {
      className: "devspace-voice-status",
      text: "Ready",
    });
    this.#partial = make(doc, "span", {
      className: "devspace-voice-partial",
    });
    const copy = make(doc, "div", {
      className: "devspace-voice-copy",
      children: [this.#status, this.#partial],
    });
    this.#openButton = make(doc, "button", {
      className: "devspace-voice-open",
      attributes: {
        type: "button",
        title: "Open AI panel",
        "aria-label": "Open AI panel",
      },
      children: [icon(doc, ICONS.sparkles, "devspace-voice-icon")],
    });
    this.#stopButton = make(doc, "button", {
      className: "devspace-voice-stop",
      attributes: {
        type: "button",
        title: "Stop voice and task",
        "aria-label": "Stop voice and task",
      },
      children: [icon(doc, ICONS.stop, "devspace-voice-icon")],
    });
    const pill = make(doc, "div", {
      className: "devspace-voice-pill",
      children: [
        this.#micButton,
        wave,
        copy,
        this.#openButton,
        this.#stopButton,
      ],
    });
    this.#element = make(doc, "div", {
      className: "devspace-voice-hud",
      attributes: {
        "data-voice-view": "orb",
        "data-voice-state": "idle",
        role: "group",
        "aria-label": "Voice browser agent",
      },
      children: [pill],
    });
    this.#root.replaceChildren(this.#element);
    this.#root.hidden = true;
    this.#micButton.addEventListener("click", event => {
      if (this.#suppressClick) {
        event.preventDefault();
        event.stopPropagation();
        this.#suppressClick = false;
        return;
      }
      this.#callbacks.onToggle?.();
    });
    this.#openButton.addEventListener("click", () =>
      this.#callbacks.onOpen?.()
    );
    this.#stopButton.addEventListener("click", () =>
      this.#callbacks.onStop?.()
    );
    this.#element.addEventListener("pointerdown", event =>
      this.#onPointerDown(event)
    );
    this.#element.addEventListener("pointermove", event =>
      this.#onPointerMove(event)
    );
    this.#element.addEventListener("pointerup", event =>
      this.#onPointerUp(event)
    );
    this.#element.addEventListener("pointercancel", event =>
      this.#onPointerUp(event)
    );
    this.#resizeHandler = () => this.#scheduleLayout();
    this.#window.addEventListener("resize", this.#resizeHandler);
  }

  setVisible(visible) {
    if (!this.#root) {
      return;
    }
    this.#root.hidden = !visible;
    if (visible) {
      this.#scheduleLayout();
    }
  }

  setLevel(level) {
    if (!this.#element) {
      return;
    }
    this.#pendingLevel = Math.max(0, Math.min(1, Number(level) || 0));
    if (this.#levelFrame) {
      return;
    }
    this.#levelFrame = this.#window.requestAnimationFrame(() => {
      this.#levelFrame = 0;
      if (!this.#element) {
        return;
      }
      const value = this.#pendingLevel;
      this.#element.style.setProperty(
        "--devspace-voice-level",
        value.toFixed(3)
      );
      const factors = [0.45, 0.8, 1, 0.65, 0.4];
      for (const [index, bar] of this.#waveBars.entries()) {
        const height = Math.max(4, Math.round(4 + value * factors[index] * 18));
        bar.style.height = `${height}px`;
      }
    });
  }

  setState(snapshot = {}) {
    if (!this.#element) {
      return;
    }
    const state = String(snapshot.state || "idle");
    let view = "bar";
    if (state === "waiting" || state === "handoff") {
      view = "needs";
    } else if (state === "idle" || state === "off") {
      view = "orb";
    }
    this.#element.dataset.voiceState = state;
    this.#element.dataset.voiceView = view;
    this.#element.dataset.voiceListening =
      state === "listening" ? "true" : "false";
    const listening = state === "listening";
    const unavailable = view === "needs" || state === "requesting";
    this.#micButton.disabled = unavailable;
    this.#micIcon.setAttribute(
      "src",
      unavailable ? ICONS.micBlocked : ICONS.mic
    );
    const labels = {
      idle: ["Start voice listening", "Start voice listening"],
      requesting: ["Starting microphone", "Starting microphone"],
      listening: ["Stop listening and transcribe", "Stop listening"],
      transcribing: ["Transcribing speech", "Transcribing"],
      dispatching: ["Starting agent", "Starting"],
      working: ["Start a new voice turn", "Start a new voice turn"],
      waiting: ["Approval needed", "Open approval"],
      handoff: ["Private step needed", "Open handoff"],
      error: ["Retry voice listening", "Retry"],
    };
    const [label, title] = labels[state] || labels.idle;
    this.#micButton.title = title;
    this.#micButton.setAttribute("aria-label", label);
    this.#micButton.classList.toggle("is-listening", listening);
    this.#element.classList.toggle("is-listening", listening);
    this.#element.classList.toggle("is-working", state === "working");
    this.#element.classList.toggle("is-error", state === "error");
    this.#element.classList.toggle("is-needs", view === "needs");
    const statusText =
      snapshot.statusText ||
      {
        idle: "Voice ready",
        requesting: "Starting microphone…",
        listening: "Listening…",
        transcribing: "Transcribing…",
        dispatching: "Starting…",
        working: "Working…",
        waiting: "Needs you",
        handoff: "Needs you",
        error: "Voice needs attention",
        off: "Voice off",
      }[state] ||
      "Voice";
    this.#status.textContent = statusText;
    this.#partial.textContent = snapshot.partial ? snapshot.partial : "";
    this.#partial.hidden = !snapshot.partial;
    this.#openButton.title =
      view === "needs" ? "Open AI panel" : "Open AI panel";
    this.#openButton.hidden = view === "orb";
    this.#stopButton.hidden = view === "orb";
    if (view !== "needs" && snapshot) {
      this.#element.dataset.voiceView = view;
    }
    this.#scheduleLayout();
  }

  setPosition(position) {
    this.#position =
      position &&
      Number.isFinite(Number(position.x)) &&
      Number.isFinite(Number(position.y))
        ? {
            x: Math.max(0, Math.min(1, Number(position.x))),
            y: Math.max(0, Math.min(1, Number(position.y))),
          }
        : null;
    this.#applyPosition();
  }

  layoutChanged() {
    this.#scheduleLayout();
  }

  #scheduleLayout() {
    if (this.#layoutFrame || !this.#element || this.#root?.hidden) {
      return;
    }
    this.#layoutFrame = this.#window.requestAnimationFrame(() => {
      this.#layoutFrame = 0;
      this.#applyPosition();
    });
  }

  #applyPosition() {
    if (!this.#element || !this.#root || this.#root.hidden) {
      return;
    }
    if (!this.#position) {
      this.#element.classList.remove("is-positioned");
      this.#element.style.left = "";
      this.#element.style.top = "";
      this.#element.style.right = "";
      this.#element.style.bottom = "";
      return;
    }
    const rootRect = this.#root.getBoundingClientRect();
    const width = this.#element.offsetWidth || 44;
    const height = this.#element.offsetHeight || 44;
    const maxLeft = Math.max(0, rootRect.width - width);
    const maxTop = Math.max(0, rootRect.height - height);
    const left = Math.max(0, Math.min(maxLeft, this.#position.x * maxLeft));
    const top = Math.max(0, Math.min(maxTop, this.#position.y * maxTop));
    this.#element.classList.add("is-positioned");
    this.#element.style.left = `${Math.round(left)}px`;
    this.#element.style.top = `${Math.round(top)}px`;
    this.#element.style.right = "auto";
    this.#element.style.bottom = "auto";
  }

  #positionFromRectangle(left, top) {
    const rootRect = this.#root.getBoundingClientRect();
    const width = this.#element.offsetWidth || 44;
    const height = this.#element.offsetHeight || 44;
    const maxLeft = Math.max(0, rootRect.width - width);
    const maxTop = Math.max(0, rootRect.height - height);
    return {
      left: Math.max(0, Math.min(maxLeft, left)),
      top: Math.max(0, Math.min(maxTop, top)),
      x: maxLeft ? Math.max(0, Math.min(1, left / maxLeft)) : 0,
      y: maxTop ? Math.max(0, Math.min(1, top / maxTop)) : 0,
    };
  }

  #onPointerDown(event) {
    if (
      event.button !== 0 ||
      event.target.closest?.("button") ||
      !this.#element ||
      this.#root.hidden
    ) {
      return;
    }
    const rect = this.#element.getBoundingClientRect();
    const rootRect = this.#root.getBoundingClientRect();
    const left = rect.left - rootRect.left;
    const top = rect.top - rootRect.top;
    this.#drag = {
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      left,
      top,
      moved: false,
    };
    try {
      this.#element.setPointerCapture(event.pointerId);
    } catch {}
  }

  #onPointerMove(event) {
    const drag = this.#drag;
    if (!drag || drag.pointerId !== event.pointerId) {
      return;
    }
    const dx = event.clientX - drag.startX;
    const dy = event.clientY - drag.startY;
    if (!drag.moved && Math.hypot(dx, dy) < 4) {
      return;
    }
    drag.moved = true;
    this.#element.classList.add("is-dragging");
    const next = this.#positionFromRectangle(drag.left + dx, drag.top + dy);
    this.#element.classList.add("is-positioned");
    this.#element.style.left = `${Math.round(next.left)}px`;
    this.#element.style.top = `${Math.round(next.top)}px`;
    this.#element.style.right = "auto";
    this.#element.style.bottom = "auto";
  }

  #onPointerUp(event) {
    const drag = this.#drag;
    if (!drag || drag.pointerId !== event.pointerId) {
      return;
    }
    this.#drag = null;
    this.#element.classList.remove("is-dragging");
    try {
      this.#element.releasePointerCapture(event.pointerId);
    } catch {}
    if (!drag.moved) {
      return;
    }
    this.#suppressClick = true;
    this.#window.setTimeout(() => {
      this.#suppressClick = false;
    }, 0);
    const rect = this.#element.getBoundingClientRect();
    const rootRect = this.#root.getBoundingClientRect();
    const next = this.#positionFromRectangle(
      rect.left - rootRect.left,
      rect.top - rootRect.top
    );
    this.#position = { x: next.x, y: next.y };
    this.#callbacks.onPositionChange?.({ x: next.x, y: next.y });
  }

  destroy() {
    if (this.#destroyed) {
      return;
    }
    this.#destroyed = true;
    if (this.#resizeHandler) {
      this.#window.removeEventListener("resize", this.#resizeHandler);
      this.#resizeHandler = null;
    }
    if (this.#layoutFrame) {
      this.#window.cancelAnimationFrame(this.#layoutFrame);
      this.#layoutFrame = 0;
    }
    if (this.#levelFrame) {
      this.#window.cancelAnimationFrame(this.#levelFrame);
      this.#levelFrame = 0;
    }
    this.#root?.replaceChildren();
    this.#element = null;
    this.#root = null;
  }
}
