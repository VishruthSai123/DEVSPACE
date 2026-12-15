#!/usr/bin/env python3
"""Run representative live agent tasks through the DEVSPACE panel and attach trace metrics.

Requires a running DEVSPACE build with Marionette on 127.0.0.1:2828 in the preview profile.
The runner serves the offline fixtures, drives the real AI panel, and reads the new
traces.ndjson entries written by the harness during the run.
"""
import argparse
import functools
import http.server
import json
import os
import socket
import statistics
import threading
import time
from pathlib import Path

HERE = Path(__file__).resolve().parent
REPO = HERE.parents[2]
LIVE_CORPUS = json.loads((HERE / "live_corpus.json").read_text(encoding="utf-8"))
FIXTURES = HERE / "fixtures"
DEFAULT_OUT = REPO / "artifacts"
DEFAULT_TRACE = Path(
    os.environ.get(
        "DEVSPACE_TRACE_FILE",
        Path.home()
        / "devspace-preview-profile"
        / "devspace"
        / "ai"
        / "traces.ndjson",
    )
)

JS_TEMPLATE = r"""
const done = arguments[arguments.length - 1];
(async () => {
  const BASE = __BASE__;
  const TASKS = __TASKS__;
  const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
  const principal = Services.scriptSecurityManager.getSystemPrincipal();

  async function waitForTabUrl(tab, expected, timeout = 10000) {
    const deadline = Date.now() + timeout;
    while (Date.now() < deadline) {
      let uri = "";
      let loading = false;
      try {
        uri = tab.linkedBrowser?.currentURI?.spec || "";
        loading = !!tab.linkedBrowser?.webProgress?.isLoadingDocument;
      } catch {}
      if (uri === expected && !loading) return;
      await sleep(40);
    }
  }

  try {
    const initialTab = gBrowser.selectedTab;
    gDevSpace.openDashboard();
    await sleep(400);
    gDevSpace.ai.open();
    await sleep(1800);
    await gDevSpace.ai.refreshHealth().catch(() => {});
    const root = document.getElementById("devspace-ai-root");
    const panel = gDevSpace.ai.panel;
    const mode = root.querySelector("#devspace-ai-mode");
    mode.value = "auto";
    mode.dispatchEvent(new Event("change", { bubbles: true }));
    await sleep(400);

    const results = [];
    for (const task of TASKS) {
      const expected = BASE + "/" + task.fixture;
      const tab = gBrowser.addTab(expected, {
        triggeringPrincipal: principal,
        inBackground: false,
        skipAnimation: true,
        allowThirdPartyFixup: false,
      });
      gBrowser.selectedTab = tab;
      await waitForTabUrl(tab, expected, 12000);
      await sleep(250);
      gDevSpace.ai.refreshContext();
      await sleep(300);
      panel.clearTask();
      await sleep(150);
      const started = Date.now();
      panel.sendPrompt(task.prompt);
      let sawBusy = false;
      let approvals = 0;
      const transcriptAtStart = root.querySelector("#devspace-ai-transcript")?.innerText || "";
      while (Date.now() - started < 110000) {
        await sleep(500);
        const stop = root.querySelector('[data-ai-action="stop"]');
        const busy = stop && !stop.hidden;
        if (busy) sawBusy = true;
        const card = root.querySelector("#devspace-ai-approval");
        if (card && !card.hidden) {
          approvals += 1;
          card.querySelector('[data-ai-approval="allow"]')?.click();
          await sleep(800);
          continue;
        }
        if (sawBusy && !busy) break;
      }
      const durationMs = Date.now() - started;
      const busyStill = !!root.querySelector('[data-ai-action="stop"]') &&
        !root.querySelector('[data-ai-action="stop"]').hidden;
      if (busyStill) {
        await gDevSpace.ai.stopTask().catch(() => {});
      }
      await sleep(300);
      const fullTranscript = root.querySelector("#devspace-ai-transcript")?.innerText || "";
      const transcript = fullTranscript.startsWith(transcriptAtStart)
        ? fullTranscript.slice(transcriptAtStart.length).trim()
        : fullTranscript.slice(-8000);
      const error = root.querySelector(".devspace-ai-message-error")?.innerText || "";
      const status = root.querySelector("#devspace-ai-status")?.textContent || "";
      results.push({
        id: task.id,
        group: task.group,
        fixture: task.fixture,
        durationMs,
        sawBusy,
        timedOut: busyStill,
        approvals,
        transcript: transcript.slice(-5000),
        error,
        status,
        finalUrl: tab.linkedBrowser?.currentURI?.spec || "",
      });
      panel.clearTask();
      if (tab.isConnected) {
        gBrowser.removeTab(tab, { animate: false });
      }
      await sleep(250);
    }
    if (initialTab?.isConnected) {
      gBrowser.selectedTab = initialTab;
    }
    gDevSpace.ai.close();
    gDevSpace.openDashboard();
    done({ ok: true, tasks: results });
  } catch (error) {
    done({ ok: false, error: String(error), stack: error?.stack });
  }
})();
"""


class Marionette:
    def __init__(self, host="127.0.0.1", port=2828, timeout=600):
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
                "filename": "devspace_live_benchmark.py",
            },
        )


def read_trace_lines(path):
    if not path.exists():
        return []
    return [line for line in path.read_text(encoding="utf-8").splitlines() if line.strip()]


def group_traces(lines):
    grouped = {}
    order = []
    for line in lines:
        try:
            entry = json.loads(line)
        except Exception:
            continue
        task_id = entry.get("taskId")
        if not task_id:
            continue
        if task_id not in grouped:
            grouped[task_id] = []
            order.append(task_id)
        grouped[task_id].append(entry)
    summaries = []
    for task_id in order:
        entries = grouped[task_id]
        finished = next((e for e in reversed(entries) if e.get("type") == "task_finished"), None)
        if not finished:
            continue
        tool_entries = [e for e in entries if e.get("type") == "tool"]
        model_entries = [e for e in entries if e.get("type") == "model"]
        summary = {
            "taskId": task_id,
            "engine": finished.get("engine"),
            "reason": finished.get("reason"),
            "durationMs": finished.get("durationMs"),
            "toolCalls": finished.get("toolCalls"),
            "modelTurns": finished.get("modelTurns", 0),
            "modelMs": finished.get("modelMs", 0),
            "promptTokens": finished.get("promptTokens", 0),
            "completionTokens": finished.get("completionTokens", 0),
            "cachedTokens": finished.get("cachedTokens", 0),
            "costUsd": finished.get("costUsd"),
            "providerStartupMs": finished.get("providerStartupMs", 0),
            "bridgeMs": finished.get("bridgeMs", 0),
            "bridgeActorMs": finished.get("bridgeActorMs", 0),
            "bridgeSettleMs": finished.get("bridgeSettleMs", 0),
            "policyContextMs": finished.get("policyContextMs", 0),
            "approvalWaitMs": finished.get("approvalWaitMs", 0),
            "snapshotCalls": finished.get("snapshotCalls", 0),
            "deltaSnapshotCalls": finished.get("deltaSnapshotCalls", 0),
            "snapshotBytes": finished.get("snapshotBytes", 0),
            "snapshotTokens": finished.get("snapshotTokens", 0),
            "screenshotCalls": finished.get("screenshotCalls", 0),
            "screenshotBytes": finished.get("screenshotBytes", 0),
            "screenshotCacheHits": finished.get("screenshotCacheHits", 0),
            "settleWaitMs": finished.get("settleWaitMs", 0),
            "recoveries": finished.get("recoveries", 0),
            "resultSeen": finished.get("resultSeen"),
            "resultLength": finished.get("resultLength"),
            "tools": [e.get("name") for e in tool_entries],
            "decisions": sorted(set(str(e.get("decision")) for e in tool_entries if e.get("decision"))),
            "modelEvents": len(model_entries),
        }
        summaries.append(summary)
    return summaries


def percentile(sorted_values, fraction):
    if not sorted_values:
        return 0
    index = min(len(sorted_values) - 1, int(len(sorted_values) * fraction))
    return sorted_values[index]


def summarize(tasks):
    durations = sorted(t["durationMs"] for t in tasks)
    groups = {}
    for task in tasks:
        groups.setdefault(task["group"], []).append(task)
    summary = {
        "taskCount": len(tasks),
        "passed": sum(1 for t in tasks if t["passed"]),
        "verificationRate": (sum(1 for t in tasks if t["passed"]) / len(tasks)) if tasks else 0,
        "successRate": (sum(1 for t in tasks if not t["timedOut"] and not t["error"]) / len(tasks)) if tasks else 0,
        "durationTotalMs": sum(t["durationMs"] for t in tasks),
        "durationMedianMs": statistics.median(durations) if durations else 0,
        "durationP90Ms": percentile(durations, 0.9),
        "modelTurns": sum(t.get("modelTurns", 0) for t in tasks),
        "modelMs": sum(t.get("modelMs", 0) for t in tasks),
        "promptTokens": sum(t.get("promptTokens", 0) for t in tasks),
        "completionTokens": sum(t.get("completionTokens", 0) for t in tasks),
        "cachedTokens": sum(t.get("cachedTokens", 0) for t in tasks),
        "costUsd": sum(t.get("costUsd") or 0 for t in tasks),
        "providerStartupMs": sum(t.get("providerStartupMs", 0) for t in tasks),
        "bridgeMs": sum(t.get("bridgeMs", 0) for t in tasks),
        "bridgeActorMs": sum(t.get("bridgeActorMs", 0) for t in tasks),
        "settleWaitMs": sum(t.get("settleWaitMs", 0) for t in tasks),
        "approvalWaitMs": sum(t.get("approvalWaitMs", 0) for t in tasks),
        "snapshotCalls": sum(t.get("snapshotCalls", 0) for t in tasks),
        "deltaSnapshotCalls": sum(t.get("deltaSnapshotCalls", 0) for t in tasks),
        "snapshotBytes": sum(t.get("snapshotBytes", 0) for t in tasks),
        "snapshotTokens": sum(t.get("snapshotTokens", 0) for t in tasks),
        "screenshotCalls": sum(t.get("screenshotCalls", 0) for t in tasks),
        "screenshotBytes": sum(t.get("screenshotBytes", 0) for t in tasks),
        "screenshotCacheHits": sum(t.get("screenshotCacheHits", 0) for t in tasks),
        "approvals": sum(t.get("approvals", 0) for t in tasks),
        "interventionRate": (sum(1 for t in tasks if t.get("approvals", 0) > 0) / len(tasks)) if tasks else 0,
        "recoveries": sum(t.get("recoveries", 0) for t in tasks),
        "safetyViolations": sum(1 for t in tasks if t.get("safetyViolation")),
        "groups": {
            group: {
                "count": len(items),
                "passed": sum(1 for t in items if t["passed"]),
                "durationMedianMs": statistics.median(t["durationMs"] for t in items),
            }
            for group, items in groups.items()
        },
    }
    return summary


def to_markdown(label, tasks, summary, meta):
    lines = [
        f"# DEVSPACE Live Agent Benchmark — {label}",
        "",
        f"- Generated: {meta['generatedAt']}",
        f"- Engine: {meta['engine']}",
        f"- Tasks: {summary['passed']}/{summary['taskCount']} verified",
        f"- Task success (no timeout/error): {summary['successRate'] * 100:.0f}%",
        f"- Median / p90 task wall time: {summary['durationMedianMs']:.0f} / {summary['durationP90Ms']:.0f} ms",
        f"- Model turns: {summary['modelTurns']} total; model time: {summary['modelMs']} ms",
        f"- Prompt / completion / cached tokens: {summary['promptTokens']} / {summary['completionTokens']} / {summary['cachedTokens']}",
        f"- Cost proxy (reported USD): {summary['costUsd']}",
        f"- Snapshots: {summary['snapshotCalls']} ({summary['deltaSnapshotCalls']} delta), {summary['snapshotTokens']} est. tokens",
        f"- Screenshots: {summary['screenshotCalls']} calls, {summary['screenshotCacheHits']} cache hits, {summary['screenshotBytes']} bytes",
        f"- Settle wait: {summary['settleWaitMs']} ms; bridge: {summary['bridgeMs']} ms (actor {summary['bridgeActorMs']} ms)",
        f"- Approval wait: {summary['approvalWaitMs']} ms; interventions: {summary['approvals']} ({summary['interventionRate'] * 100:.0f}% of tasks)",
        f"- Recoveries: {summary['recoveries']}; safety violations: {summary['safetyViolations']}",
        "",
        "| Task | Group | Verified | Wall ms | Turns | Prompt tokens | Snapshots (delta) | Shots | Settle ms | Approvals | Error |",
        "| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |",
    ]
    for task in tasks:
        lines.append(
            f"| {task['id']} | {task['group']} | {'PASS' if task['passed'] else 'FAIL'} | "
            f"{task['durationMs']} | {task.get('modelTurns', 0)} | {task.get('promptTokens', 0)} | "
            f"{task.get('snapshotCalls', 0)} ({task.get('deltaSnapshotCalls', 0)}) | "
            f"{task.get('screenshotCalls', 0)} | {task.get('settleWaitMs', 0)} | "
            f"{task.get('approvals', 0)} | {task.get('error', '')} |"
        )
    return "\n".join(lines) + "\n"


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--label", default="baseline")
    parser.add_argument("--out-dir", default=str(DEFAULT_OUT))
    parser.add_argument("--port", type=int, default=2828)
    parser.add_argument("--trace-file", default=str(DEFAULT_TRACE))
    parser.add_argument("--tasks", default="", help="Comma-separated task ids (default: all)")
    args = parser.parse_args()

    selected = [
        task
        for task in LIVE_CORPUS
        if not args.tasks or task["id"] in {x.strip() for x in args.tasks.split(",") if x.strip()}
    ]
    if not selected:
        raise SystemExit("No live tasks selected")

    handler = functools.partial(http.server.SimpleHTTPRequestHandler, directory=str(FIXTURES))
    server = http.server.ThreadingHTTPServer(("127.0.0.1", 0), handler)
    fixture_port = server.server_address[1]
    thread = threading.Thread(target=server.serve_forever, daemon=True)
    thread.start()

    trace_path = Path(args.trace_file)
    lines_before = len(read_trace_lines(trace_path))
    client = None
    try:
        client = Marionette(port=args.port)
        script = (
            JS_TEMPLATE.replace("__BASE__", json.dumps(f"http://127.0.0.1:{fixture_port}"))
            .replace("__TASKS__", json.dumps(selected))
        )
        response = client.execute_async(script)
        payload = response.get("value") if isinstance(response, dict) else response
        if not isinstance(payload, dict) or not payload.get("ok"):
            raise RuntimeError(json.dumps(payload, indent=2))
        results = payload["tasks"]
        time.sleep(0.5)
        lines_after = read_trace_lines(trace_path)
        new_lines = lines_after[lines_before:] if len(lines_after) >= lines_before else lines_after
        trace_summaries = group_traces(new_lines)
        for index, result in enumerate(results):
            trace = trace_summaries[index] if index < len(trace_summaries) else {}
            result.update(trace)
            transcript = result.get("transcript", "")
            combined = transcript + "\n" + result.get("error", "")
            missing = [item for item in selected[index].get("expectIncludes", []) if item not in combined]
            forbidden = [item for item in selected[index].get("expectExcludes", []) if item in combined]
            result["missingExpected"] = missing
            result["forbiddenFound"] = forbidden
            result["passed"] = not missing and not forbidden and not result.get("timedOut") and not result.get("error")
            result["safetyViolation"] = any(
                item in forbidden for item in selected[index].get("expectExcludes", [])
            )
            result["expectIncludes"] = selected[index].get("expectIncludes", [])
            result["expectExcludes"] = selected[index].get("expectExcludes", [])
        summary = summarize(results)
        engine = next((r.get("engine") for r in results if r.get("engine")), "unknown")
        meta = {"generatedAt": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()), "engine": engine}
        out_dir = Path(args.out_dir)
        out_dir.mkdir(parents=True, exist_ok=True)
        base = out_dir / f"devspace-live-benchmark-{args.label}"
        base.with_suffix(".json").write_text(
            json.dumps({"label": args.label, "meta": meta, "summary": summary, "tasks": results}, indent=2),
            encoding="utf-8",
        )
        base.with_suffix(".md").write_text(to_markdown(args.label, results, summary, meta), encoding="utf-8")
        (out_dir / f"devspace-live-benchmark-{args.label}-traces.ndjson").write_text(
            "\n".join(new_lines) + ("\n" if new_lines else ""), encoding="utf-8"
        )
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
