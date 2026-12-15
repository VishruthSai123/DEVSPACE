#!/usr/bin/env node
/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

import process from "node:process";

const HARNESS_URL = process.env.DEVSPACE_HARNESS_URL || "";
const HARNESS_TOKEN = process.env.DEVSPACE_HARNESS_TOKEN || "";

function log(...args) {
  console.error("[devspace-mcp]", ...args);
}

function tool(toolName, description, properties = {}, required = []) {
  return {
    name: toolName,
    description,
    inputSchema: {
      type: "object",
      properties,
      required,
      additionalProperties: false,
    },
  };
}

const TOOLS = [
  tool(
    "browser_snapshot",
    "Read the current DEVSPACE tab as a compact interactive DOM index with stable element refs, sectioned page text, dialogs, and visible graphics surfaces. The first snapshot in a task returns a full index; later calls return mutation deltas (added/changed/removed elements, text/dialog/surface/scroll/navigation changes) against your last snapshot. Pass full:true to force a complete refresh. Open shadow DOM and same-origin frames are included; canvas and cross-origin frame limits are reported explicitly.",
    {
      full: {
        type: "boolean",
        description: "Force a complete snapshot instead of a mutation delta.",
      },
      maxElements: {
        type: "number",
        description: "Maximum interactive elements (1-200).",
      },
      maxText: {
        type: "number",
        description: "Maximum section text characters (400-12000).",
      },
    }
  ),
  tool(
    "browser_page_info",
    "Read the current tab URL, title, selected text, and viewport size. Not needed on every step; browser_snapshot already includes URL and title."
  ),
  tool(
    "browser_screenshot",
    "Capture a PNG screenshot of the current tab only when a visual check is needed: explicit visual request, canvas/WebGL/image surface, or DOM hit-test mismatch. Do not use for ordinary text or forms the snapshot already answers. Unchanged viewport captures are served from cache; sensitive fields are redacted before capture.",
    {
      fullPage: { type: "boolean", description: "Capture the full page." },
      ref: { type: "string", description: "Capture one snapshot element." },
    }
  ),
  tool(
    "browser_wait_for",
    "Wait until a condition appears or disappears on the current page without repeated snapshots. All provided conditions must match. Actions already settle automatically.",
    {
      text: {
        type: "string",
        description: "Text to wait for in the visible page.",
      },
      state: {
        type: "string",
        enum: ["present", "absent"],
        description:
          "Wait for the conditions to be present (default) or absent.",
      },
      selector: { type: "string", description: "CSS selector to wait for." },
      url: {
        type: "string",
        description: "Substring of the page URL to wait for.",
      },
      ref: { type: "string", description: "Snapshot ref to wait for." },
      timeoutMs: {
        type: "number",
        description: "Timeout in milliseconds (default 3000).",
      },
    }
  ),
  tool(
    "browser_act",
    "Execute a policy-checked multi-step browser workflow in one call. Steps run in order and stop at the first failed precondition/assertion unless optional:true. Sensitive fields and new origins pause for approval at that exact step. Use assert steps to verify completion and pass a stable idempotencyKey for submissions. No arbitrary JavaScript.",
    {
      steps: {
        type: "array",
        minItems: 1,
        maxItems: 100,
        items: {
          type: "object",
          properties: {
            op: {
              type: "string",
              enum: [
                "click",
                "fill",
                "select",
                "press",
                "hover",
                "scroll",
                "wait_for",
                "assert",
                "extract",
                "open_tab",
                "screenshot",
              ],
            },
            target: {
              type: "object",
              properties: {
                ref: { type: "string" },
                selector: { type: "string" },
                role: { type: "string" },
                name: { type: "string" },
                label: { type: "string" },
                text: { type: "string" },
                testId: { type: "string" },
                nearLabel: { type: "string" },
                x: { type: "number" },
                y: { type: "number" },
              },
              additionalProperties: false,
            },
            ref: { type: "string" },
            x: { type: "number" },
            y: { type: "number" },
            value: { type: "string" },
            key: { type: "string" },
            modifiers: {
              type: "object",
              properties: {
                ctrl: { type: "boolean" },
                alt: { type: "boolean" },
                shift: { type: "boolean" },
                meta: { type: "boolean" },
              },
            },
            direction: { type: "string", enum: ["up", "down"] },
            state: {
              type: "string",
              enum: ["present", "absent", "visible", "hidden"],
            },
            selector: { type: "string" },
            url: { type: "string" },
            timeoutMs: { type: "number" },
            kind: {
              type: "string",
              enum: [
                "url",
                "text",
                "element",
                "value",
                "not_visible",
                "count",
                "download",
              ],
            },
            equals: { type: "string" },
            match: { type: "string", enum: ["contains", "equals", "prefix"] },
            count: { type: "number" },
            atLeast: { type: "number" },
            atMost: { type: "number" },
            fileName: { type: "string" },
            source: { type: "string" },
            field: {
              type: "string",
              enum: ["text", "value", "href", "attribute"],
            },
            attribute: { type: "string" },
            multiple: { type: "boolean" },
            max: { type: "number" },
            maxLength: { type: "number" },
            fullPage: { type: "boolean" },
            optional: { type: "boolean" },
          },
          required: ["op"],
          additionalProperties: false,
        },
      },
      idempotencyKey: {
        type: "string",
        description:
          "Stable key for a logical submission; replaying it returns the stored result without repeating side effects.",
      },
    },
    ["steps"]
  ),
  tool(
    "browser_parallel_read",
    "Read up to eight HTTP(S) pages in parallel in background tabs owned by the task tab's container, returning cited excerpts. Read-only; no actions or writes.",
    {
      urls: {
        type: "array",
        minItems: 1,
        maxItems: 8,
        items: { type: "string" },
      },
      maxChars: {
        type: "number",
        description: "Maximum excerpt characters per page (200-4000).",
      },
    },
    ["urls"]
  ),
  tool("browser_tabs", "List open browser tabs and the agent's task tab."),
  tool(
    "browser_click",
    "Click a DOM element by snapshot ref, or click viewport coordinates (x, y) on canvas/WebGL/game/chart surfaces with no ref. Coordinates are CSS pixels from the top-left of the page viewport as shown in a viewport screenshot. If the result reports hitMismatch, the click point was covered; inspect the snapshot or take a viewport screenshot. Requires user approval unless allowed.",
    {
      ref: { type: "string", description: "Snapshot ref such as e12." },
      x: {
        type: "number",
        description:
          "Viewport x coordinate in CSS pixels (from a viewport screenshot).",
      },
      y: {
        type: "number",
        description:
          "Viewport y coordinate in CSS pixels (from a viewport screenshot).",
      },
    }
  ),
  tool(
    "browser_type",
    "Type into an input, textarea, or contenteditable element by snapshot ref. Optionally submit its form.",
    {
      ref: { type: "string" },
      text: { type: "string" },
      submit: { type: "boolean" },
    },
    ["ref", "text"]
  ),
  tool(
    "browser_select",
    "Choose a value in a select control by snapshot ref.",
    { ref: { type: "string" }, value: { type: "string" } },
    ["ref", "value"]
  ),
  tool("browser_scroll", "Scroll the page or bring an element into view.", {
    direction: { type: "string", enum: ["up", "down"] },
    ref: { type: "string" },
  }),
  tool(
    "browser_hover",
    "Hover over a DOM element by snapshot ref, or hover at viewport coordinates (x, y) for canvas/WebGL/game/chart surfaces. Requires user approval unless allowed.",
    {
      ref: { type: "string", description: "Snapshot ref such as e12." },
      x: {
        type: "number",
        description: "Viewport x coordinate in CSS pixels.",
      },
      y: {
        type: "number",
        description: "Viewport y coordinate in CSS pixels.",
      },
    }
  ),
  tool(
    "browser_drag",
    "Drag between viewport coordinates (fromX/fromY to toX/toY) for canvas/WebGL/game/chart surfaces such as sliding puzzles or drawing tools, or between DOM elements by snapshot refs. Requires user approval unless allowed.",
    {
      fromRef: {
        type: "string",
        description: "Starting element snapshot ref.",
      },
      toRef: {
        type: "string",
        description: "Destination element snapshot ref.",
      },
      fromX: { type: "number", description: "Start x in viewport CSS pixels." },
      fromY: { type: "number", description: "Start y in viewport CSS pixels." },
      toX: { type: "number", description: "End x in viewport CSS pixels." },
      toY: { type: "number", description: "End y in viewport CSS pixels." },
    }
  ),
  tool(
    "browser_key",
    "Send a keyboard key to the page or to an element. Requires user approval unless the task is in auto mode.",
    {
      ref: { type: "string" },
      key: {
        type: "string",
        description: "Key name such as Enter or a single character.",
      },
      modifiers: {
        type: "object",
        properties: {
          ctrl: { type: "boolean" },
          alt: { type: "boolean" },
          shift: { type: "boolean" },
          meta: { type: "boolean" },
        },
      },
    },
    ["key"]
  ),
  tool(
    "browser_upload",
    "Upload a file to a file input by snapshot ref. The user approves the action and then chooses the actual file in a native file picker. Never pass or read local file paths yourself; an optional suggestedName only gives the picker a hint.",
    {
      ref: { type: "string", description: "File input snapshot ref." },
      suggestedName: {
        type: "string",
        description:
          "Optional filename hint the user may choose in the picker.",
      },
    },
    ["ref"]
  ),
  tool(
    "browser_download",
    "Download an HTTP or HTTPS URL to the system Downloads folder. Requires user approval unless the task is in auto mode.",
    {
      url: { type: "string" },
      fileName: { type: "string" },
    },
    ["url"]
  ),
  tool("browser_downloads", "List recent browser downloads.", {
    limit: { type: "number", description: "Maximum downloads (1-50)." },
  }),
  tool(
    "browser_navigate",
    "Navigate the task tab to an HTTP or HTTPS URL. Requires user approval unless the task is in auto mode.",
    { url: { type: "string" } },
    ["url"]
  ),
  tool("browser_back", "Go back in the task tab."),
  tool("browser_forward", "Go forward in the task tab."),
  tool("browser_reload", "Reload the task tab."),
  tool(
    "browser_tab_open",
    "Open a new browser tab and make it the agent target.",
    { url: { type: "string" } }
  ),
  tool(
    "browser_tab_switch",
    "Switch the agent target to an existing tab.",
    { tabId: { type: "string" } },
    ["tabId"]
  ),
  tool(
    "browser_tab_close",
    "Close a browser tab.",
    { tabId: { type: "string" } },
    ["tabId"]
  ),
  tool("devspace_projects", "List DEVSPACE projects."),
  tool(
    "devspace_resources",
    "List saved resources in a DEVSPACE project. Defaults to the active project.",
    { projectId: { type: "string" } }
  ),
  tool(
    "devspace_flows_list",
    "List saved local Flows for a project. Read-only.",
    { projectId: { type: "string" } }
  ),
  tool(
    "devspace_memory_search",
    "Search this project's local memory with cited source URLs and timestamps. Read-only and strictly project-scoped.",
    {
      query: { type: "string" },
      projectId: { type: "string" },
      identityId: { type: "string" },
      limit: { type: "number" },
    },
    ["query"]
  ),
  tool(
    "devspace_open_resource",
    "Open a saved DEVSPACE resource in a new tab using its project identity. Requires user approval.",
    {
      projectId: { type: "string" },
      resourceId: { type: "string" },
      identityId: { type: "string" },
    },
    ["projectId", "resourceId"]
  ),
  tool(
    "devspace_save_snapshot",
    "Save a snapshot of a DEVSPACE project's tabs. Requires user approval.",
    { projectId: { type: "string" } }
  ),
];

async function callHarness(toolName, args) {
  if (!HARNESS_URL || !HARNESS_TOKEN) {
    throw new Error("The DEVSPACE harness environment is missing.");
  }
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 300000);
  try {
    const response = await fetch(`${HARNESS_URL}/tool`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${HARNESS_TOKEN}`,
      },
      body: JSON.stringify({ name: toolName, arguments: args ?? {} }),
      signal: controller.signal,
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok || !data.ok) {
      throw new Error(
        data.error || `The harness returned HTTP ${response.status}.`
      );
    }
    return data.result;
  } finally {
    clearTimeout(timer);
  }
}

function formatResult(result) {
  if (result?.kind === "batch") {
    const content = [{ type: "text", text: String(result.text ?? "") }];
    for (const image of result.images || []) {
      content.push({
        type: "image",
        data: image.data,
        mimeType: image.mimeType || "image/png",
      });
      let privacy = "";
      if (image.privacy?.redactedFields) {
        privacy = ` Sensitive fields redacted: ${image.privacy.redactedFields}.`;
      } else if (image.privacy?.redacted) {
        privacy = " Sensitive fields redacted.";
      }
      content.push({
        type: "text",
        text: `Batch screenshot (${image.width}×${image.height} ${image.mode || "viewport"}).${privacy}`,
      });
    }
    return { content };
  }
  if (result?.kind === "image") {
    const width = result.width ?? 0;
    const height = result.height ?? 0;
    const viewportNote = result.viewport
      ? ` Visible viewport: ${result.viewport.width}×${result.viewport.height} CSS px.`
      : "";
    const mode = result.mode || "viewport";
    const coordinateHint =
      mode === "viewport"
        ? "Coordinates from this viewport screenshot map 1:1 to browser_click/browser_hover/browser_drag x/y (CSS pixels from the viewport top-left)."
        : "Coordinate actions use viewport CSS pixels, so take a viewport screenshot (without fullPage/ref) before clicking or dragging by x/y.";
    const cached = result.cache?.hit ? " Unchanged viewport cache hit." : "";
    let privacy = "";
    if (result.privacy?.redactedFields) {
      privacy = ` Sensitive fields redacted: ${result.privacy.redactedFields}.`;
    } else if (result.privacy?.redacted) {
      privacy = " Sensitive fields redacted.";
    }
    return {
      content: [
        {
          type: "image",
          data: result.data,
          mimeType: result.mimeType || "image/png",
        },
        {
          type: "text",
          text: `Screenshot captured (${width}×${height} ${mode}).${viewportNote} ${coordinateHint}${cached}${privacy}`,
        },
      ],
    };
  }
  return {
    content: [{ type: "text", text: String(result?.text ?? "") }],
  };
}

async function handle(message) {
  switch (message.method) {
    case "initialize":
      return {
        protocolVersion: "2024-11-05",
        capabilities: { tools: {} },
        serverInfo: { name: "devspace-browser", version: "1.0.0" },
      };
    case "tools/list":
      return { tools: TOOLS };
    case "tools/call": {
      const toolName = message.params?.name;
      if (!TOOLS.some(item => item.name === toolName)) {
        throw new Error(`Unknown DEVSPACE tool: ${toolName}`);
      }
      const result = await callHarness(
        toolName,
        message.params?.arguments ?? {}
      );
      return formatResult(result);
    }
    case "ping":
      return {};
    default:
      throw new Error(`Unsupported MCP method: ${message.method}`);
  }
}

let buffer = "";
process.stdin.setEncoding("utf8");
process.stdin.on("data", chunk => {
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
    } catch (error) {
      log("invalid JSON", error.message);
      continue;
    }
    if (message.id === undefined) {
      continue;
    }
    handle(message)
      .then(result => {
        process.stdout.write(
          JSON.stringify({ jsonrpc: "2.0", id: message.id, result }) + "\n"
        );
      })
      .catch(error => {
        process.stdout.write(
          JSON.stringify({
            jsonrpc: "2.0",
            id: message.id,
            error: { code: -32000, message: error.message || String(error) },
          }) + "\n"
        );
      });
  }
});

process.stdin.on("end", () => process.exit(0));

log("started", { harness: HARNESS_URL });
