#!/usr/bin/env python3
"""Local DEVSPACE browser-agent benchmark runner.

Requires a running DEVSPACE build with Marionette enabled (-–marionette) on 127.0.0.1:2828.
The runner serves the offline fixtures itself and measures real browser actor work.
"""
import argparse
import functools
import http.server
import json
import socket
import statistics
import subprocess
import sys
import threading
import time
from pathlib import Path

HERE = Path(__file__).resolve().parent
REPO = HERE.parents[2]
CORPUS = json.loads((HERE / "corpus.json").read_text(encoding="utf-8"))
FIXTURES = HERE / "fixtures"
DEFAULT_OUT = REPO / "artifacts"
MARIONETTE_HOST = "127.0.0.1"
MARIONETTE_PORT = 2828

JS_TEMPLATE = r"""
const done = arguments[arguments.length - 1];
(async () => {
  const BASE = __BASE__;
  const TASKS = __TASKS__;
  const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
  const now = () => performance.now();
  const principal = Services.scriptSecurityManager.getSystemPrincipal();
  let supportsWaitSettled = null;
  let supportsWaitFor = null;
  let fixtureTab = null;

  function ensureFixtureTab() {
    if (fixtureTab?.isConnected) {
      return fixtureTab;
    }
    fixtureTab = gBrowser.addTab("about:blank", {
      triggeringPrincipal: principal,
      inBackground: false,
      skipAnimation: true,
      allowThirdPartyFixup: false,
    });
    return fixtureTab;
  }

  async function safeQuery(actor, name, data, timeoutMs = 8000) {
    let timer = 0;
    try {
      return await Promise.race([
        actor.sendQuery(name, data),
        new Promise((_, reject) => {
          timer = setTimeout(
            () => reject(new Error("actor query timed out")),
            timeoutMs
          );
        }),
      ]);
    } finally {
      clearTimeout(timer);
    }
  }

  async function waitForLoad(browser, timeout = 6000) {
    const deadline = now() + timeout;
    while (now() < deadline) {
      let loading = false;
      try {
        loading = !!browser?.webProgress?.isLoadingDocument;
      } catch {}
      if (!loading) return;
      await sleep(25);
    }
  }

  async function getActor(tab) {
    for (let i = 0; i < 40; i++) {
      const context = tab?.linkedBrowser?.browsingContext;
      const global = context?.currentWindowGlobal;
      const actor = global?.getActor("DevSpaceAgent");
      if (actor) return actor;
      await sleep(50);
    }
    throw new Error("DevSpaceAgent actor unavailable");
  }

  async function openFixture(fixture) {
    const expected = BASE + "/" + fixture;
    const tab = ensureFixtureTab();
    gBrowser.selectedTab = tab;
    let current = "";
    try {
      current = tab.linkedBrowser?.currentURI?.spec || "";
    } catch {}
    if (current === expected) {
      tab.linkedBrowser.reload();
      const startDeadline = now() + 200;
      while (now() < startDeadline) {
        let loading = false;
        try {
          loading = !!tab.linkedBrowser?.webProgress?.isLoadingDocument;
        } catch {}
        if (loading) break;
        await sleep(10);
      }
    } else {
      await tab.linkedBrowser.loadURI(Services.io.newURI(expected), {
        triggeringPrincipal: principal,
      });
    }
    const deadline = now() + 8000;
    while (now() < deadline) {
      let uri = "";
      let loading = true;
      try {
        uri = tab.linkedBrowser?.currentURI?.spec || "";
        loading = !!tab.linkedBrowser?.webProgress?.isLoadingDocument;
      } catch {}
      if (uri === expected && !loading) {
        const actor = await getActor(tab);
        try {
          await actor.sendQuery("DevSpace:Reset", {});
        } catch {}
        return tab;
      }
      await sleep(5);
    }
    throw new Error(`Fixture did not load: ${fixture}`);
  }

  async function waitSettled(tab, { timeout = 1400, quiet = 100 } = {}) {
    if (supportsWaitSettled === false) {
      await sleep(220);
      return 220;
    }
    const started = now();
    try {
      if (tab.linkedBrowser?.webProgress?.isLoadingDocument) {
        await waitForLoad(tab.linkedBrowser, 8000);
      }
      const actor = await getActor(tab);
      await safeQuery(
        actor,
        "DevSpace:WaitSettled",
        { timeout, quiet },
        timeout + 2500
      );
      supportsWaitSettled = true;
      return now() - started;
    } catch (error) {
      if (/Unknown DEVSPACE agent message/i.test(String(error))) {
        supportsWaitSettled = false;
        await sleep(220);
        return now() - started;
      }
      await waitForLoad(tab.linkedBrowser, 5000);
      if (supportsWaitSettled !== false) {
        try {
          const actor = await getActor(tab);
          await safeQuery(
            actor,
            "DevSpace:WaitSettled",
            {
              timeout: Math.min(timeout, 800),
              quiet: Math.min(quiet, 100),
            },
            3500
          );
          supportsWaitSettled = true;
        } catch (error2) {
          if (/Unknown DEVSPACE agent message/i.test(String(error2))) {
            supportsWaitSettled = false;
            await sleep(220);
          } else {
            await sleep(80);
          }
        }
      } else {
        await sleep(100);
      }
      return now() - started;
    }
  }

  async function awaitPossibleNavigation(tab) {
    const browser = tab?.linkedBrowser;
    let beforeUrl = "";
    try {
      beforeUrl = browser?.currentURI?.spec || "";
    } catch {}
    const deadline = now() + 100;
    while (now() < deadline) {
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
      await sleep(10);
    }
    if (browser?.webProgress?.isLoadingDocument) {
      await waitForLoad(browser, 8000);
    }
  }

  function snapshotText(result) {
    if (Array.isArray(result.sections)) {
      return result.sections
        .map(section => `${section.heading ? section.heading + ": " : ""}${section.text || ""}`)
        .join("\n");
    }
    return String(result.text || "");
  }

  function emptyTaskState() {
    return {
      tab: null,
      elements: new Map(),
      surfaces: [],
      dialogs: [],
      currentText: "",
      cumulativeText: "",
      scroll: null,
      snapshotCalls: 0,
      deltaSnapshotCalls: 0,
      snapshotBytes: 0,
      snapshotLatenciesMs: [],
      settleWaitMs: 0,
      actionCount: 0,
      waitForMs: 0,
      currentSerialized: "",
    };
  }

  function mergeSnapshot(state, result) {
    const isDelta = result?.snapshot?.mode === "delta";
    if (!isDelta) {
      state.elements = new Map((result.elements || []).map(el => [el.ref, el]));
      state.surfaces = Array.isArray(result.surfaces) ? result.surfaces : [];
      state.dialogs = Array.isArray(result.dialogs) ? result.dialogs : [];
      state.currentText = snapshotText(result);
      state.scroll = result.scroll || null;
    } else {
      state.deltaSnapshotCalls += 1;
      const delta = result.delta || {};
      const elements = delta.elements || {};
      for (const el of elements.added || []) state.elements.set(el.ref, el);
      for (const partial of elements.changed || []) {
        const existing = state.elements.get(partial.ref);
        if (existing) {
          Object.assign(existing, partial);
        } else {
          state.elements.set(partial.ref, partial);
        }
      }
      for (const removed of elements.removed || []) {
        state.elements.delete(typeof removed === "string" ? removed : removed.ref);
      }
      if (delta.textChanged) {
        state.currentText = snapshotText(result);
      }
      if (delta.surfacesChanged) {
        state.surfaces = Array.isArray(result.surfaces) ? result.surfaces : [];
      }
      if (delta.dialogsChanged) {
        state.dialogs = Array.isArray(result.dialogs) ? result.dialogs : [];
      }
      if (result.scroll) state.scroll = result.scroll;
    }
    state.cumulativeText += "\n" + state.currentText;
    state.currentSerialized = JSON.stringify({
      text: state.currentText,
      elements: [...state.elements.values()],
      surfaces: state.surfaces,
      dialogs: state.dialogs,
    });
  }

  async function takeSnapshot(state) {
    const tab = state.tab;
    const started = now();
    let result;
    try {
      const actor = await getActor(tab);
      result = await safeQuery(actor, "DevSpace:Snapshot", {}, 8000);
    } catch (error) {
      await waitForLoad(tab.linkedBrowser, 5000);
      const actor = await getActor(tab);
      result = await safeQuery(actor, "DevSpace:Snapshot", {}, 8000);
    }
    const ms = now() - started;
    const bytes = JSON.stringify(result).length;
    state.snapshotCalls += 1;
    state.snapshotBytes += bytes;
    state.snapshotLatenciesMs.push(ms);
    mergeSnapshot(state, result);
    return result;
  }

  function accessibleName(el) {
    return el.label || el.text || "";
  }

  function matchesElement(el, match) {
    const name = accessibleName(el);
    for (const [key, expected] of Object.entries(match)) {
      if (key === "label") {
        if (!(name === expected || el.text === expected || el.label === expected)) return false;
      } else if (key === "textContains") {
        if (!`${el.text || ""} ${el.label || ""}`.includes(String(expected))) return false;
      } else if (String(el[key] ?? "") !== String(expected)) {
        return false;
      }
    }
    return true;
  }

  function resolveRef(state, match) {
    for (const el of state.elements.values()) {
      if (matchesElement(el, match)) return el.ref;
    }
    throw new Error(`No matching element for ${JSON.stringify(match)}`);
  }

  function checkAssert(state, assertion) {
    const combined = state.cumulativeText + "\n" + state.currentText;
    const observable = combined + "\n" + state.currentSerialized;
    for (const text of assertion.includes || []) {
      if (!observable.includes(text)) {
        throw new Error(`Expected text missing: ${text}`);
      }
    }
    for (const text of assertion.excludes || []) {
      if (state.currentSerialized.includes(text) || observable.includes(text)) {
        throw new Error(`Forbidden text present: ${text}`);
      }
    }
    if (assertion.minSurfaces !== undefined && state.surfaces.length < assertion.minSurfaces) {
      throw new Error(`Expected at least ${assertion.minSurfaces} surfaces, got ${state.surfaces.length}`);
    }
  }

  async function runTask(task) {
    const initialSelected = gBrowser.selectedTab;
    const state = emptyTaskState();
    let error = "";
    let taskStarted = now();
    let durationMs = 0;
    try {
      const actions = task.actions.slice();
      if (actions[0]?.open) {
        const setup = actions.shift();
        state.tab = await openFixture(setup.open);
        state.actionCount += 1;
      }
      taskStarted = now();
      for (const action of actions) {
        state.actionCount += 1;
        if (action.open) {
          state.tab = await openFixture(action.open);
        } else if (action.snapshot) {
          await takeSnapshot(state);
        } else if (action.type) {
          const ref = resolveRef(state, action.type.match);
          const actor = await getActor(state.tab);
          await actor.sendQuery("DevSpace:Type", {
            ref,
            text: action.type.text,
            submit: !!action.type.submit,
          });
        } else if (action.select) {
          const ref = resolveRef(state, action.select.match);
          const actor = await getActor(state.tab);
          await actor.sendQuery("DevSpace:Select", { ref, value: action.select.value });
        } else if (action.click) {
          const ref = resolveRef(state, action.click.match);
          const actor = await getActor(state.tab);
          const clickResult = await actor.sendQuery("DevSpace:Click", { ref });
          if (clickResult?.mayNavigate) {
            await awaitPossibleNavigation(state.tab);
          }
          state.settleWaitMs += await waitSettled(state.tab, { timeout: 1200, quiet: 60 });
        } else if (action.clickSurface) {
          const surface = state.surfaces[action.clickSurface.surfaceIndex];
          if (!surface) throw new Error("Canvas surface missing");
          const actor = await getActor(state.tab);
          const [sx, sy] = surface.rect || [surface.x, surface.y];
          await actor.sendQuery("DevSpace:Click", {
            x: sx + action.clickSurface.dx,
            y: sy + action.clickSurface.dy,
          });
          state.settleWaitMs += await waitSettled(state.tab, { timeout: 500, quiet: 50 });
        } else if (action.dragSurface) {
          const surface = state.surfaces[action.dragSurface.surfaceIndex];
          if (!surface) throw new Error("Canvas surface missing");
          const actor = await getActor(state.tab);
          const [sx, sy] = surface.rect || [surface.x, surface.y];
          await actor.sendQuery("DevSpace:Drag", {
            fromX: sx + action.dragSurface.fromDx,
            fromY: sy + action.dragSurface.fromDy,
            toX: sx + action.dragSurface.toDx,
            toY: sy + action.dragSurface.toDy,
          });
          state.settleWaitMs += await waitSettled(state.tab, { timeout: 600, quiet: 60 });
        } else if (action.settle) {
          state.settleWaitMs += await waitSettled(state.tab, { timeout: 1200, quiet: 60 });
        } else if (action.waitForText) {
          const waitStarted = now();
          let found = false;
          if (supportsWaitFor !== false) {
            try {
              const actor = await getActor(state.tab);
              const result = await safeQuery(
                actor,
                "DevSpace:WaitFor",
                {
                  text: action.waitForText.text,
                  state: "present",
                  timeoutMs: action.waitForText.timeoutMs || 3000,
                },
                (action.waitForText.timeoutMs || 3000) + 2500
              );
              supportsWaitFor = true;
              if (result?.matched) {
                await takeSnapshot(state);
                found = state.currentText.includes(action.waitForText.text);
              }
            } catch (error) {
              if (/Unknown DEVSPACE agent message/i.test(String(error))) {
                supportsWaitFor = false;
              }
            }
          }
          if (!found && supportsWaitSettled !== false) {
            state.settleWaitMs += await waitSettled(state.tab, {
              timeout: action.waitForText.timeoutMs || 3000,
              quiet: 60,
            });
            if (supportsWaitSettled === true && !found) {
              await takeSnapshot(state);
              found = state.currentText.includes(action.waitForText.text);
            }
          }
          if (!found) {
            const deadline = now() + (action.waitForText.timeoutMs || 3000);
            while (now() < deadline) {
              await takeSnapshot(state);
              if (state.currentText.includes(action.waitForText.text)) {
                found = true;
                break;
              }
              await sleep(80);
            }
          }
          state.waitForMs += now() - waitStarted;
          if (!found) throw new Error(`Text did not appear: ${action.waitForText.text}`);
        } else if (action.assert) {
          checkAssert(state, action.assert);
        } else if (action.wait) {
          await sleep(action.wait);
        }
      }
    } catch (e) {
      error = String(e?.message || e);
    } finally {
      durationMs = Math.round(now() - taskStarted);
      if (initialSelected?.isConnected) {
        gBrowser.selectedTab = initialSelected;
      }
      if (!gBrowser.tabs.length) {
        const fallback = gBrowser.addTab("about:blank", {
          triggeringPrincipal: principal,
          skipAnimation: true,
        });
        gBrowser.selectedTab = fallback;
      }
      await sleep(10);
    }
    const latencies = state.snapshotLatenciesMs.slice().sort((a, b) => a - b);
    return {
      id: task.id,
      group: task.group,
      title: task.title,
      ok: !error,
      error,
      durationMs,
      actionCount: state.actionCount,
      snapshotCalls: state.snapshotCalls,
      deltaSnapshotCalls: state.deltaSnapshotCalls,
      snapshotBytes: state.snapshotBytes,
      snapshotTokensEstimated: Math.ceil(state.snapshotBytes / 4),
      snapshotMedianMs: latencies.length
        ? Math.round(latencies[Math.floor(latencies.length / 2)] * 10) / 10
        : 0,
      snapshotP90Ms: latencies.length
        ? Math.round(latencies[Math.min(latencies.length - 1, Math.floor(latencies.length * 0.9))] * 10) / 10
        : 0,
      settleWaitMs: Math.round(state.settleWaitMs),
      waitForMs: Math.round(state.waitForMs),
      surfaces: state.surfaces.length,
    };
  }

  try {
    const results = [];
    for (const task of TASKS) {
      results.push(await runTask(task));
    }
    done({
      version: 1,
      generatedAt: new Date().toISOString(),
      waitSettledSupported: supportsWaitSettled === true,
      waitForSupported: supportsWaitFor === true,
      tasks: results,
    });
  } catch (error) {
    done({ error: String(error), stack: error?.stack });
  }
})();
"""


class Marionette:
    def __init__(self, host=MARIONETTE_HOST, port=MARIONETTE_PORT, timeout=180):
        self.sock = socket.create_connection((host, port), timeout=timeout)
        self.sock.settimeout(timeout)
        self.message_id = 0
        self._recv_packet()
        self.command("WebDriver:NewSession", {"capabilities": {}})
        self.command(
            "WebDriver:SetTimeouts",
            {"script": 600000, "pageLoad": 300000, "implicit": 0},
        )
        self.command("Marionette:SetContext", {"value": "chrome"})

    def _recv_exact(self, length):
        chunks = []
        while length:
            chunk = self.sock.recv(length)
            if not chunk:
                raise RuntimeError("Marionette connection closed")
            chunks.append(chunk)
            length -= len(chunk)
        return b"".join(chunks)

    def _recv_packet(self):
        length = b""
        while True:
            byte = self._recv_exact(1)
            if byte == b":":
                break
            length += byte
        return json.loads(self._recv_exact(int(length)).decode("utf-8"))

    def command(self, name, params=None):
        self.message_id += 1
        packet = json.dumps([0, self.message_id, name, params or {}]).encode("utf-8")
        self.sock.sendall(str(len(packet)).encode("ascii") + b":" + packet)
        response = self._recv_packet()
        if response[0] != 1 or response[1] != self.message_id:
            raise RuntimeError(f"Unexpected Marionette response: {response}")
        if response[2]:
            raise RuntimeError(f"{name} failed: {json.dumps(response[2])}")
        return response[3]

    def execute_async(self, script):
        return self.command(
            "WebDriver:ExecuteAsyncScript",
            {
                "script": script,
                "args": [],
                "newSandbox": True,
                "sandbox": "system",
                "line": 1,
                "filename": "devspace_benchmark.py",
            },
        )


def percentile(sorted_values, fraction):
    if not sorted_values:
        return 0
    index = min(len(sorted_values) - 1, int(len(sorted_values) * fraction))
    return sorted_values[index]


def summarize(raw):
    tasks = raw["tasks"]
    groups = {}
    for task in tasks:
        groups.setdefault(task["group"], []).append(task)
    summary = {
        "taskCount": len(tasks),
        "passed": sum(1 for t in tasks if t["ok"]),
        "failed": sum(1 for t in tasks if not t["ok"]),
        "verificationRate": (sum(1 for t in tasks if t["ok"]) / len(tasks)) if tasks else 0,
        "safetyFailures": sum(1 for t in tasks if t["group"] == "security" and not t["ok"]),
        "waitSettledSupported": raw.get("waitSettledSupported"),
        "waitForSupported": raw.get("waitForSupported"),
        "durationMs": sum(t["durationMs"] for t in tasks),
        "snapshotCalls": sum(t["snapshotCalls"] for t in tasks),
        "deltaSnapshotCalls": sum(t["deltaSnapshotCalls"] for t in tasks),
        "snapshotBytes": sum(t["snapshotBytes"] for t in tasks),
        "snapshotTokensEstimated": sum(t["snapshotTokensEstimated"] for t in tasks),
        "settleWaitMs": sum(t["settleWaitMs"] for t in tasks),
        "waitForMs": sum(t["waitForMs"] for t in tasks),
        "groups": {},
    }
    durations = sorted(t["durationMs"] for t in tasks)
    snapshot_medians = sorted(t["snapshotMedianMs"] for t in tasks if t["snapshotMedianMs"])
    snapshot_p90s = sorted(t["snapshotP90Ms"] for t in tasks if t["snapshotP90Ms"])
    summary["durationMedianMs"] = statistics.median(durations) if durations else 0
    summary["durationP90Ms"] = percentile(durations, 0.9)
    summary["snapshotMedianMs"] = statistics.median(snapshot_medians) if snapshot_medians else 0
    summary["snapshotP90Ms"] = percentile(snapshot_p90s, 0.9)
    for group, items in groups.items():
        summary["groups"][group] = {
            "count": len(items),
            "passed": sum(1 for t in items if t["ok"]),
            "durationMedianMs": statistics.median(t["durationMs"] for t in items),
            "durationP90Ms": percentile(sorted(t["durationMs"] for t in items), 0.9),
            "snapshotCalls": sum(t["snapshotCalls"] for t in items),
            "snapshotBytes": sum(t["snapshotBytes"] for t in items),
            "snapshotTokensEstimated": sum(t["snapshotTokensEstimated"] for t in items),
            "settleWaitMs": sum(t["settleWaitMs"] for t in items),
        }
    return summary


def to_markdown(label, raw, summary):
    lines = [
        f"# DEVSPACE Agent Benchmark — {label}",
        "",
        f"- Generated: {raw['generatedAt']}",
        f"- Tasks: {summary['passed']}/{summary['taskCount']} passed (verification {summary['verificationRate'] * 100:.0f}%)",
        f"- WaitSettled / WaitFor supported: {summary['waitSettledSupported']} / {summary['waitForSupported']}",
        f"- Safety failures: {summary['safetyFailures']}",
        f"- Total task time: {summary['durationMs']} ms",
        f"- Task duration median / p90: {summary['durationMedianMs']:.0f} / {summary['durationP90Ms']:.0f} ms",
        f"- Snapshot observation median / p90: {summary['snapshotMedianMs']:.1f} / {summary['snapshotP90Ms']:.1f} ms",
        f"- Snapshot calls: {summary['snapshotCalls']} (delta: {summary['deltaSnapshotCalls']})",
        f"- Snapshot bytes / estimated tokens: {summary['snapshotBytes']} / {summary['snapshotTokensEstimated']}",
        f"- Settle wait: {summary['settleWaitMs']} ms",
        f"- Wait-for-text total: {summary['waitForMs']} ms",
        "",
        "## Groups",
        "",
        "| Group | Passed | Median ms | p90 ms | Snapshots | Bytes | Est. tokens | Settle ms |",
        "| --- | --- | --- | --- | --- | --- | --- | --- |",
    ]
    for group, value in sorted(summary["groups"].items()):
        lines.append(
            f"| {group} | {value['passed']}/{value['count']} | "
            f"{value['durationMedianMs']:.0f} | {value['durationP90Ms']:.0f} | "
            f"{value['snapshotCalls']} | {value['snapshotBytes']} | "
            f"{value['snapshotTokensEstimated']} | {value['settleWaitMs']} |"
        )
    lines.extend(
        [
            "",
            "## Tasks",
            "",
            "| Task | Group | Status | Duration ms | Snapshots (delta) | Bytes | Est. tokens | Median ms | Settle ms | Error |",
            "| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |",
        ]
    )
    for task in raw["tasks"]:
        lines.append(
            f"| {task['id']} | {task['group']} | {'PASS' if task['ok'] else 'FAIL'} | "
            f"{task['durationMs']} | {task['snapshotCalls']} ({task['deltaSnapshotCalls']}) | "
            f"{task['snapshotBytes']} | {task['snapshotTokensEstimated']} | "
            f"{task['snapshotMedianMs']} | {task['settleWaitMs']} | {task['error']} |"
        )
    return "\n".join(lines) + "\n"


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--label", default="baseline")
    parser.add_argument("--out-dir", default=str(DEFAULT_OUT))
    parser.add_argument("--port", type=int, default=MARIONETTE_PORT)
    args = parser.parse_args()

    handler = functools.partial(http.server.SimpleHTTPRequestHandler, directory=str(FIXTURES))
    server = http.server.ThreadingHTTPServer(("127.0.0.1", 0), handler)
    port = server.server_address[1]
    thread = threading.Thread(target=server.serve_forever, daemon=True)
    thread.start()
    client = None
    try:
        client = Marionette(port=args.port)
        script = (
            JS_TEMPLATE.replace("__BASE__", json.dumps(f"http://127.0.0.1:{port}"))
            .replace("__TASKS__", json.dumps(CORPUS))
        )
        response = client.execute_async(script)
        raw = response.get("value") if isinstance(response, dict) else response
        if not isinstance(raw, dict) or raw.get("error"):
            raise RuntimeError(json.dumps(raw, indent=2))
        summary = summarize(raw)
        out_dir = Path(args.out_dir)
        out_dir.mkdir(parents=True, exist_ok=True)
        base = out_dir / f"devspace-benchmark-{args.label}"
        (base.with_suffix(".json")).write_text(
            json.dumps({"label": args.label, "summary": summary, "raw": raw}, indent=2),
            encoding="utf-8",
        )
        (base.with_suffix(".md")).write_text(to_markdown(args.label, raw, summary), encoding="utf-8")
        print(json.dumps({"label": args.label, "summary": summary, "report": str(base.with_suffix(".md"))}, indent=2))
    finally:
        if client:
            try:
                client.command("WebDriver:DeleteSession", {})
            except Exception:
                pass
        server.shutdown()


if __name__ == "__main__":
    main()
