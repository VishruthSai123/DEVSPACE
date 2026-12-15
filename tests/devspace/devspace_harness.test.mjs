import test from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import {
  existsSync,
  mkdtempSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const SERVER = fileURLToPath(
  new URL("../../src/zen/devspace/ai/harness/server.mjs", import.meta.url)
);
const MCP_SERVER = fileURLToPath(
  new URL("../../src/zen/devspace/ai/harness/mcp-server.mjs", import.meta.url)
);
const TOKEN = "devspace-test-token";
const DATA_DIR = mkdtempSync(join(tmpdir(), "devspace-harness-"));
let child;
let baseUrl;

function startHarness() {
  return new Promise((resolve, reject) => {
    child = spawn(
      process.execPath,
      [SERVER, "--port", "0", "--data-dir", DATA_DIR],
      { stdio: ["pipe", "pipe", "pipe"], windowsHide: true }
    );
    let buffer = "";
    const timer = setTimeout(
      () => reject(new Error("harness did not become ready")),
      15000
    );
    child.stdout.setEncoding("utf8");
    child.stdout.on("data", chunk => {
      buffer += chunk;
      let newline;
      while ((newline = buffer.indexOf("\n")) >= 0) {
        const line = buffer.slice(0, newline).trim();
        buffer = buffer.slice(newline + 1);
        if (!line) {
          continue;
        }
        let message;
        try {
          message = JSON.parse(line);
        } catch {
          continue;
        }
        if (message.type === "ready") {
          clearTimeout(timer);
          baseUrl = `http://127.0.0.1:${message.port}`;
          resolve();
        }
      }
    });
    child.stderr.setEncoding("utf8");
    child.stderr.on("data", () => {});
    child.on("error", error => {
      clearTimeout(timer);
      reject(error);
    });
    child.stdin.write(JSON.stringify({ type: "init", token: TOKEN }) + "\n");
  });
}

function request(path, options = {}) {
  return fetch(`${baseUrl}${path}`, {
    ...options,
    headers: {
      Authorization: `Bearer ${TOKEN}`,
      "Content-Type": "application/json",
      ...(options.headers || {}),
    },
  });
}

test.before(async () => {
  await startHarness();
});

test.after(() => {
  child?.kill();
  rmSync(DATA_DIR, { recursive: true, force: true, maxRetries: 8, retryDelay: 100 });
});

test("health reports the provider registry", async () => {
  const response = await request("/health");
  assert.equal(response.status, 200);
  const health = await response.json();
  assert.ok(Array.isArray(health.providers));
  assert.ok(health.engines);
  assert.ok(health.providers.some(provider => provider.id === "local"));
  assert.equal(health.settings.limits.maxToolCalls, 80);
  assert.equal(health.settings.limits.taskTimeoutMinutes, 15);
  assert.ok(Array.isArray(health.settings.definitions));
  assert.equal(health.settings.definitions.length, 6);
  const claude = health.providers.find(provider => provider.id === "claude-code");
  assert.ok(claude.setup);
  assert.ok(claude.setup.signInCommand);
  assert.ok(claude.capabilities);
  assert.ok(Array.isArray(claude.capabilities.reasoning));
});

test("ai settings file drives limits, disabled providers, and custom paths", async () => {
  const settingsPath = join(DATA_DIR, "settings.json");
  writeFileSync(
    settingsPath,
    JSON.stringify({
      version: 2,
      engine: "codex",
      reasoning: { codex: "high" },
      limits: {
        maxToolCalls: 12,
        taskTimeoutMinutes: 3,
        maxModelTurns: 9,
        batchMaxSteps: 17,
        parallelReadUrls: 2,
        parallelReadConcurrency: 1,
      },
      providers: {
        paths: { "claude-code": "C:\\definitely-missing\\claude.exe" },
        disabled: ["local"],
        custom: [
          {
            id: "my-agent",
            label: "My Agent",
            command: "C:\\definitely-missing\\my-agent.exe",
            args: ["acp"],
          },
        ],
      },
    })
  );
  try {
    const health = await (await request("/health")).json();
    assert.equal(health.settings.limits.maxToolCalls, 12);
    assert.equal(health.settings.limits.batchMaxSteps, 17);
    assert.equal(health.settings.reasoning.codex, "high");
    assert.equal(health.policy.batchActions.maxSteps, 17);
    assert.equal(health.policy.parallelRead.maxUrls, 2);
    assert.equal(health.policy.parallelRead.concurrency, 1);
    const local = health.providers.find(provider => provider.id === "local");
    assert.equal(local.disabled, true);
    assert.equal(local.browserTools, false);
    const claude = health.providers.find(provider => provider.id === "claude-code");
    assert.match(claude.error, /configured binary/i);
    const custom = health.providers.find(provider => provider.id === "acp:my-agent");
    assert.ok(custom);
    assert.match(custom.error, /not found|was not found/i);
  } finally {
    writeFileSync(settingsPath, JSON.stringify({ version: 2 }));
  }
});

test("policy normalizes and stores allowed origins", async () => {
  const response = await request("/policy", {
    method: "POST",
    body: JSON.stringify({
      allowedDomains: ["https://example.com/path", "not a url", "http://localhost:8787"],
    }),
  });
  assert.equal(response.status, 200);
  const data = await response.json();
  assert.deepEqual(data.allowedDomains, [
    "https://example.com",
    "http://localhost:8787",
  ]);
  assert.deepEqual(data.sitePolicies, [
    {
      origin: "https://example.com",
      decision: "allow",
      scope: "persistent",
    },
    {
      origin: "http://localhost:8787",
      decision: "allow",
      scope: "persistent",
    },
  ]);
});

test("site policies keep allow/deny and session/persistent scope", async () => {
  const response = await request("/policy", {
    method: "POST",
    body: JSON.stringify({
      sitePolicies: [
        {
          origin: "https://bank.example/account",
          decision: "deny",
          scope: "persistent",
        },
        {
          origin: "https://docs.example/path",
          decision: "allow",
          scope: "session",
        },
        { origin: "not a url", decision: "allow", scope: "session" },
        { origin: "https://odd.example", decision: "other", scope: "other" },
      ],
    }),
  });
  assert.equal(response.status, 200);
  const data = await response.json();
  assert.deepEqual(data.allowedDomains, [
    "https://docs.example",
    "https://odd.example",
  ]);
  assert.deepEqual(data.sitePolicies, [
    {
      origin: "https://bank.example",
      decision: "deny",
      scope: "persistent",
    },
    {
      origin: "https://docs.example",
      decision: "allow",
      scope: "session",
    },
    {
      origin: "https://odd.example",
      decision: "allow",
      scope: "persistent",
    },
  ]);
  const health = await (await request("/health")).json();
  assert.equal(health.policy.screenshotPrivacy, "sensitive-fields-redacted");
  assert.equal(health.policy.uploadMode, "native-file-picker");
  assert.deepEqual(health.policy.coordinateActions, [
    "browser_click",
    "browser_hover",
    "browser_drag",
  ]);
  assert.equal(health.policy.sitePolicies.length, 3);
});

test("invalid approval modes are rejected", async () => {
  const response = await request("/mode", {
    method: "POST",
    body: JSON.stringify({ approvalMode: "everything" }),
  });
  assert.equal(response.status, 400);
  const data = await response.json();
  assert.match(data.error, /Invalid approval mode/);
});

test("unknown approvals return not found", async () => {
  const response = await request("/approval", {
    method: "POST",
    body: JSON.stringify({ id: "missing", decision: "allow" }),
  });
  assert.equal(response.status, 404);
  const data = await response.json();
  assert.equal(data.ok, false);
});

test("audit returns recent records and can be cleared", async () => {
  writeFileSync(
    join(DATA_DIR, "tasks.ndjson"),
    [
      JSON.stringify({ ts: "2026-01-01T00:00:00.000Z", tool: "first" }),
      JSON.stringify({ ts: "2026-01-01T00:00:01.000Z", tool: "second" }),
    ].join("\n") + "\n"
  );
  const response = await request("/audit?limit=1");
  assert.equal(response.status, 200);
  const data = await response.json();
  assert.equal(data.entries.length, 1);
  assert.equal(data.entries[0].tool, "second");

  const cleared = await request("/audit", { method: "DELETE" });
  assert.equal(cleared.status, 200);
  const after = await request("/audit");
  const empty = await after.json();
  assert.deepEqual(empty.entries, []);
  assert.equal(existsSync(join(DATA_DIR, "tasks.ndjson")), false);
});

test("history merges start and finish records", async () => {
  writeFileSync(
    join(DATA_DIR, "history.ndjson"),
    [
      JSON.stringify({
        type: "started",
        id: "task-a",
        prompt: "first",
        startedAt: 1,
      }),
      JSON.stringify({
        type: "started",
        id: "task-b",
        prompt: "second",
        startedAt: 2,
      }),
      JSON.stringify({
        type: "finished",
        id: "task-a",
        status: "done",
        finishedAt: 3,
      }),
    ].join("\n") + "\n"
  );
  const response = await request("/history?limit=5");
  assert.equal(response.status, 200);
  const data = await response.json();
  assert.equal(data.tasks.length, 2);
  assert.equal(data.tasks[0].id, "task-b");
  assert.equal(data.tasks[1].id, "task-a");
  assert.equal(data.tasks[1].status, "done");
  assert.equal(data.tasks[1].prompt, "first");

  writeFileSync(join(DATA_DIR, "traces.ndjson"), "{}\n");
  writeFileSync(join(DATA_DIR, "traces.ndjson.1"), "{}\n");
  const cleared = await request("/history", { method: "DELETE" });
  assert.equal(cleared.status, 200);
  assert.equal(existsSync(join(DATA_DIR, "traces.ndjson")), false);
  assert.equal(existsSync(join(DATA_DIR, "traces.ndjson.1")), false);
});

test("mcp server exposes compact snapshot, wait, and smart vision schemas", async () => {
  const mcp = spawn(process.execPath, [MCP_SERVER], {
    stdio: ["pipe", "pipe", "pipe"],
    windowsHide: true,
  });
  try {
    const send = message =>
      mcp.stdin.write(JSON.stringify({ jsonrpc: "2.0", ...message }) + "\n");
    let buffer = "";
    const pending = new Map();
    const messages = [];
    mcp.stdout.setEncoding("utf8");
    mcp.stdout.on("data", chunk => {
      buffer += chunk;
      let newline;
      while ((newline = buffer.indexOf("\n")) >= 0) {
        const line = buffer.slice(0, newline).trim();
        buffer = buffer.slice(newline + 1);
        if (!line) {
          continue;
        }
        const message = JSON.parse(line);
        messages.push(message);
        const waiter = pending.get(message.id);
        if (waiter) {
          pending.delete(message.id);
          waiter(message);
        }
      }
    });
    const waitFor = id =>
      new Promise((resolve, reject) => {
        const existing = messages.find(message => message.id === id);
        if (existing) {
          resolve(existing);
          return;
        }
        const timer = setTimeout(
          () => reject(new Error("MCP response timed out")),
          5000
        );
        pending.set(id, message => {
          clearTimeout(timer);
          resolve(message);
        });
      });
    send({
      id: 1,
      method: "initialize",
      params: { protocolVersion: "2024-11-05", capabilities: {} },
    });
    await waitFor(1);
    send({ id: 2, method: "tools/list", params: {} });
    const response = await waitFor(2);
    const tools = response.result.tools;
    const byName = new Map(tools.map(tool => [tool.name, tool]));
    assert.ok(byName.has("browser_wait_for"));
    assert.ok(byName.has("browser_act"));
    assert.ok(byName.has("browser_parallel_read"));
    assert.ok(byName.has("devspace_memory_search"));
    assert.ok(byName.has("devspace_flows_list"));
    assert.equal(
      byName.get("browser_act").inputSchema.properties.steps.maxItems,
      100
    );
    assert.equal(
      byName.get("browser_parallel_read").inputSchema.properties.urls.maxItems,
      8
    );
    const snapshot = byName.get("browser_snapshot");
    assert.ok(snapshot.inputSchema.properties.full);
    assert.ok(snapshot.inputSchema.properties.maxText);
    assert.match(snapshot.description, /delta/i);
    assert.match(byName.get("browser_screenshot").description, /cache/i);
    const wait = byName.get("browser_wait_for");
    assert.ok(wait.inputSchema.properties.text);
    assert.ok(wait.inputSchema.properties.timeoutMs);
  } finally {
    mcp.kill();
  }
});

test("project memory is cited, isolated, exportable, and deletable", async () => {
  const index = async (projectId, content) => {
    const response = await request("/memory/index", {
      method: "POST",
      body: JSON.stringify({
        projectId,
        kind: "page",
        url: `https://${projectId}.example/page`,
        title: `${projectId} pricing`,
        content,
      }),
    });
    assert.equal(response.status, 200);
    assert.equal((await response.json()).ok, true);
  };
  await index("project-a", "Alpha product pricing is twenty dollars.");
  await index("project-b", "Beta product pricing is twenty five dollars.");

  const searchA = await (
    await request("/memory/search?projectId=project-a&q=pricing")
  ).json();
  assert.equal(searchA.results.length, 1);
  assert.match(searchA.results[0].url, /project-a\.example/);
  assert.match(searchA.results[0].citation, /project-a\.example/);
  assert.ok(searchA.results[0].timestamp);

  const searchB = await (
    await request("/memory/search?projectId=project-b&q=pricing")
  ).json();
  assert.equal(searchB.results.length, 1);
  assert.match(searchB.results[0].url, /project-b\.example/);

  const leak = await (
    await request("/memory/search?projectId=project-a&q=beta")
  ).json();
  assert.equal(leak.results.length, 0);

  const exported = await (
    await request("/memory/export?projectId=project-a")
  ).json();
  assert.equal(exported.documents.length, 1);

  const removed = await (
    await request("/memory?projectId=project-a", { method: "DELETE" })
  ).json();
  assert.equal(removed.removed, 1);
  const after = await (
    await request("/memory/search?projectId=project-a&q=pricing")
  ).json();
  assert.equal(after.results.length, 0);
  const stillThere = await (
    await request("/memory/search?projectId=project-b&q=pricing")
  ).json();
  assert.equal(stillThere.results.length, 1);
});
