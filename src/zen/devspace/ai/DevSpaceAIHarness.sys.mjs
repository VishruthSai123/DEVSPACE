/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

import { Subprocess } from "resource://gre/modules/Subprocess.sys.mjs";

const READY_TIMEOUT = 25000;

export class DevSpaceAIHarness {
  #window;
  #dataDir;
  #onExit;
  #proc = null;
  #port = 0;
  #token = "";
  #running = false;
  #stopping = false;
  #readyPromise = null;
  #readyResolve = null;
  #readyReject = null;
  #readyTimer = null;
  #abortController = null;
  #eventLoop = null;
  #stderr = "";

  constructor(window, dataDir, { onExit } = {}) {
    this.#window = window;
    this.#dataDir = dataDir;
    this.#onExit = onExit;
  }

  get running() {
    return this.#running;
  }

  get port() {
    return this.#port;
  }

  get token() {
    return this.#token;
  }

  get dataDir() {
    return this.#dataDir;
  }

  get stderr() {
    return this.#stderr;
  }

  async #exists(path) {
    try {
      return await IOUtils.exists(path);
    } catch {
      return false;
    }
  }

  async #findNode() {
    const override = Services.prefs.getStringPref("devspace.ai.nodePath", "");
    if (override && (await this.#exists(override))) {
      return override;
    }
    try {
      const found = await Subprocess.pathSearch("node");
      if (found && (await this.#exists(found))) {
        return found;
      }
    } catch {
      // PATH lookup is best-effort.
    }
    const candidates = [];
    const programFiles = Services.env.get("ProgramFiles");
    const localAppData = Services.env.get("LOCALAPPDATA");
    const home =
      Services.env.get("USERPROFILE") || Services.env.get("HOME") || "";
    if (programFiles) {
      candidates.push(PathUtils.join(programFiles, "nodejs", "node.exe"));
    }
    if (localAppData) {
      candidates.push(
        PathUtils.join(localAppData, "Programs", "nodejs", "node.exe")
      );
    }
    if (home) {
      candidates.push(
        PathUtils.join(home, "scoop", "apps", "nodejs", "current", "node.exe")
      );
    }
    candidates.push(
      "/usr/local/bin/node",
      "/opt/homebrew/bin/node",
      "/usr/bin/node"
    );
    for (const candidate of candidates) {
      if (await this.#exists(candidate)) {
        return candidate;
      }
    }
    return null;
  }

  async #findHarness() {
    const greDir = Services.dirsvc.get("GreD", Ci.nsIFile).path;
    const candidates = [
      PathUtils.join(greDir, "browser", "devspace_ai", "server.mjs"),
      PathUtils.join(greDir, "devspace_ai", "server.mjs"),
      PathUtils.join(
        PathUtils.profileDir,
        "devspace",
        "ai",
        "harness",
        "server.mjs"
      ),
    ];
    for (const candidate of candidates) {
      if (await this.#exists(candidate)) {
        return candidate;
      }
    }
    throw new Error(
      "The local AI harness files were not found in this DEVSPACE build."
    );
  }

  #newToken() {
    const bytes = new Uint8Array(32);
    this.#window.crypto.getRandomValues(bytes);
    return Array.from(bytes, byte => byte.toString(16).padStart(2, "0")).join(
      ""
    );
  }

  async #readLines(pipe, onLine) {
    let buffer = "";
    while (true) {
      let chunk;
      try {
        chunk = await pipe.readString();
      } catch {
        break;
      }
      if (!chunk) {
        break;
      }
      buffer += chunk;
      let newline;
      while ((newline = buffer.indexOf("\n")) >= 0) {
        const line = buffer.slice(0, newline).trim();
        buffer = buffer.slice(newline + 1);
        if (line) {
          onLine(line);
        }
      }
    }
  }

  async #readStderr(pipe) {
    while (true) {
      let chunk;
      try {
        chunk = await pipe.readString();
      } catch {
        break;
      }
      if (!chunk) {
        break;
      }
      this.#stderr = (this.#stderr + chunk).slice(-12000);
    }
  }

  async #handleBrowserRequest(message) {
    try {
      const result = await this.bridge.handle(message.method, message.params);
      await this.#write({
        type: "browser-response",
        id: message.id,
        ok: true,
        result,
      });
    } catch (error) {
      await this.#write({
        type: "browser-response",
        id: message.id,
        ok: false,
        error: error.message || String(error),
      });
    }
  }

  async #write(message) {
    if (!this.#proc?.stdin) {
      return;
    }
    try {
      await this.#proc.stdin.write(JSON.stringify(message) + "\n");
    } catch {
      // The harness has already exited.
    }
  }

  #handleLine(line) {
    let message;
    try {
      message = JSON.parse(line);
    } catch {
      return;
    }
    if (message.type === "ready") {
      this.#port = message.port;
      this.#running = true;
      this.#window.clearTimeout(this.#readyTimer);
      this.#readyResolve?.(message);
      this.#readyResolve = null;
      this.#readyReject = null;
      return;
    }
    if (message.type === "browser-request") {
      this.#handleBrowserRequest(message);
    }
  }

  async start(bridge) {
    if (this.#running) {
      return { port: this.#port };
    }
    if (this.#readyPromise) {
      const ready = await this.#readyPromise;
      return { port: ready.port };
    }
    this.bridge = bridge;
    this.#stopping = false;
    this.#stderr = "";
    this.#readyPromise = new Promise((resolve, reject) => {
      this.#readyResolve = resolve;
      this.#readyReject = reject;
    });
    this.#readyTimer = this.#window.setTimeout(() => {
      this.#readyReject?.(
        new Error(
          `The local AI harness did not start in time.${this.#stderr ? `\n${this.#stderr.trim()}` : ""}`
        )
      );
      this.#readyReject = null;
      this.#readyResolve = null;
    }, READY_TIMEOUT);
    try {
      const node = await this.#findNode();
      if (!node) {
        throw new Error(
          "Node.js 20 or newer is required for the local AI harness. Install Node.js or set devspace.ai.nodePath."
        );
      }
      const harnessPath = await this.#findHarness();
      const mcpPath = PathUtils.join(
        PathUtils.parent(harnessPath),
        "mcp-server.mjs"
      );
      await IOUtils.makeDirectory(this.#dataDir, {
        createAncestors: true,
        ignoreExisting: true,
      });
      this.#token = this.#newToken();
      this.#proc = await Subprocess.call({
        command: node,
        arguments: [
          harnessPath,
          "--port",
          "0",
          "--data-dir",
          this.#dataDir,
          "--mcp-server",
          mcpPath,
        ],
        stdin: "pipe",
        stdout: "pipe",
        stderr: "pipe",
      });
      await this.#write({ type: "init", token: this.#token });
      this.#readLines(this.#proc.stdout, line => this.#handleLine(line));
      this.#readStderr(this.#proc.stderr);
      this.#proc.wait().then(
        () => this.#handleExit(),
        () => this.#handleExit()
      );
      const ready = await this.#readyPromise;
      return { port: ready.port };
    } catch (error) {
      this.#window.clearTimeout(this.#readyTimer);
      this.#readyReject = null;
      this.#readyResolve = null;
      this.#readyPromise = null;
      this.#running = false;
      try {
        this.#proc?.kill();
      } catch {
        // Already gone.
      }
      this.#proc = null;
      throw error;
    }
  }

  #handleExit() {
    const wasRunning = this.#running;
    this.#running = false;
    this.#proc = null;
    this.#window.clearTimeout(this.#readyTimer);
    this.#readyReject?.(
      new Error(
        `The local AI harness exited before it was ready.${this.#stderr ? `\n${this.#stderr.trim()}` : ""}`
      )
    );
    this.#readyReject = null;
    this.#readyResolve = null;
    this.#readyPromise = null;
    this.#abortController?.abort();
    this.#abortController = null;
    if (wasRunning && !this.#stopping) {
      this.#onExit?.(this.#stderr);
    }
  }

  async request(path, { method = "GET", body } = {}) {
    if (!this.#running) {
      throw new Error("The local AI harness is not running.");
    }
    const headers = { Authorization: `Bearer ${this.#token}` };
    if (body !== undefined) {
      headers["Content-Type"] = "application/json";
    }
    const response = await fetch(`http://127.0.0.1:${this.#port}${path}`, {
      method,
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
      throw new Error(
        data.error || `The harness returned HTTP ${response.status}.`
      );
    }
    return data;
  }

  async requestRaw(path, { method = "POST", body, headers = {}, signal } = {}) {
    if (!this.#running) {
      throw new Error("The local AI harness is not running.");
    }
    const response = await fetch(`http://127.0.0.1:${this.#port}${path}`, {
      method,
      headers: {
        Authorization: `Bearer ${this.#token}`,
        ...headers,
      },
      body,
      signal,
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
      throw new Error(
        data.error || `The harness returned HTTP ${response.status}.`
      );
    }
    return data;
  }

  async connectEvents(onEvent, onError) {
    if (!this.#running || this.#eventLoop) {
      return;
    }
    this.#abortController?.abort();
    this.#abortController = new AbortController();
    const signal = this.#abortController.signal;
    this.#eventLoop = (async () => {
      while (this.#running && !signal.aborted) {
        try {
          const response = await fetch(
            `http://127.0.0.1:${this.#port}/events`,
            {
              headers: { Authorization: `Bearer ${this.#token}` },
              signal,
            }
          );
          if (!response.ok || !response.body) {
            throw new Error(
              `The harness event stream returned HTTP ${response.status}.`
            );
          }
          const reader = response.body.getReader();
          const decoder = new TextDecoder();
          let buffer = "";
          while (true) {
            const { done, value } = await reader.read();
            if (done) {
              break;
            }
            buffer += decoder.decode(value, { stream: true });
            let boundary;
            while ((boundary = buffer.indexOf("\n\n")) >= 0) {
              const frame = buffer.slice(0, boundary);
              buffer = buffer.slice(boundary + 2);
              const data = frame
                .split("\n")
                .filter(line => line.startsWith("data:"))
                .map(line => line.slice(5).trim())
                .join("\n");
              if (!data) {
                continue;
              }
              try {
                onEvent(JSON.parse(data));
              } catch {
                // Ignore malformed events.
              }
            }
          }
        } catch (error) {
          if (signal.aborted || !this.#running) {
            break;
          }
          onError?.(error);
        }
        if (this.#running && !signal.aborted) {
          await new Promise(resolve => this.#window.setTimeout(resolve, 1500));
        }
      }
      this.#eventLoop = null;
    })();
  }

  async stop() {
    this.#stopping = true;
    this.#abortController?.abort();
    this.#abortController = null;
    this.#eventLoop = null;
    const proc = this.#proc;
    this.#proc = null;
    this.#running = false;
    this.#port = 0;
    this.#token = "";
    if (proc) {
      await this.#writeTo(proc, { type: "shutdown" });
      try {
        await proc.kill(500);
      } catch {
        // Already gone.
      }
    }
  }

  async #writeTo(proc, message) {
    try {
      await proc.stdin.write(JSON.stringify(message) + "\n");
    } catch {
      // Already gone.
    }
  }
}
