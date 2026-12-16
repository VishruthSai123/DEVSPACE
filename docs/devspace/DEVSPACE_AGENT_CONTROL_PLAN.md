# DEVSPACE Agent Control and Privacy Plan

Updated: 2026-12-14

## Objective

Close the production gaps that stop DEVSPACE's browser agent from operating
visual pages and from giving the user precise control over what it may do:

1. Agent takeover and visible action targeting.
2. Native file-picker uploads.
3. Per-site allow/deny policy with session and persistent scope.
4. Screenshot privacy for sensitive fields.

The work also covers the missing capability shown by a chess/canvas page: the
agent could see a viewport screenshot but had no DOM ref to click. Coordinate
input and graphics-surface discovery are therefore part of the same action layer.

## Design references

- `milind-soni/OpenMausBot` (Apache 2.0): local engine harness, approval broker,
  embedded browser ownership, and the user-takeover pattern. No code vendored.
- `browser-use`, Playwright MCP, and the browser-use harness: viewport
  screenshot plus coordinate action loops and stable refs. No code vendored.
- Existing Zen/Firefox primitives: `JSWindowActor`, `Window.synthesizeMouseEvent`,
  `WindowGlobalParent.drawSnapshot`, `nsIFilePicker`, and Downloads/IOUtils.
- DEVSPACE constraints: browser chrome stays the security boundary; no CDP
  debugging port, no arbitrary page JavaScript from the agent, and no separate
  visual theme.

## Implemented architecture

| Need | Implementation |
| --- | --- |
| Canvas/WebGL discovery | Snapshots report visible `canvas`, large SVG, `embed`, and `object` surfaces with viewport rects, canvas backing size, frame, shadow-root, and focusability metadata. |
| Canvas action | `browser_click` accepts `x`/`y`; `browser_hover` accepts `x`/`y`; `browser_drag` accepts `fromX`/`fromY` and `toX`/`toY` in viewport CSS pixels. DOM refs remain the primary path. |
| Real page interaction | The child actor uses Firefox's synthesized pointer/mouse path (`synthesizeMouseEvent`) with hit testing, so canvas pointerdown/move/up and click handlers receive real events. Refs still use real mouse input at element centers, with a DOM fallback only if synthesis is unavailable. |
| Visible targeting | A closed-shadow fixed overlay draws a magenta pointer, target outline, drag trail area, and `DEVSPACE · action` pill. It ignores pointer input and auto-clears after 1.7 s, on stop, takeover, task completion, or before a screenshot. |
| Takeover | While working or waiting for approval, the panel shows a `Take over` row. It stops the harness task, rejects pending approvals, clears the task-tab ownership and page overlay, focuses page content, and keeps the transcript with `You have control`. |
| Native upload | `browser_upload` requires a file-input ref and optional `suggestedName`. After approval, `nsIFilePicker` opens; only the user-selected regular file is read, capped at 5 MB, and injected. Cancel reads nothing. Agent-supplied paths are never used as the source. |
| Site policy | Per-origin `Allow`/`Deny` with `This session`/`Always` scope. Deny blocks page tools and is audited as `blocked_by_policy`; allow only auto-approves non-sensitive actions. Sensitive actions always ask and hide memory actions. |
| Persistence | Persistent policies are stored in `settings.json`; session policies live only in controller memory. Legacy `allowedDomains` settings migrate to persistent allow policies, and the setting is still written for older readers. |
| Screenshot privacy | Before capture, the actor returns sensitive field rectangles for the top document, open shadow roots, and same-origin frames. The bridge paints opaque `REDACTED` masks into the viewport/full-page/element bitmap and reports the count. Capture fails if the rectangle query fails. |
| Tab stability | The task tab id follows navigation, tab opens/switches, and resource opens. Tab listings and switching are scoped to the task's identity container and workspace. |

## Policy behavior

| Site policy | Non-sensitive page action | Sensitive action |
| --- | --- | --- |
| None | Ask per approval mode | Always ask |
| Allow, current session | Auto-approved | Always ask |
| Allow, persistent | Auto-approved | Always ask |
| Deny, current session | Blocked | Blocked |
| Deny, persistent | Blocked | Blocked |

Auto mode additionally auto-approves non-sensitive actions on the starting
origin unless that origin has a deny policy. A declined action never remembers
approval.

## Implementation sequence (completed)

- [x] Add graphics-surface discovery and viewport coordinate metadata to
      snapshots and page info.
- [x] Add coordinate click/hover/drag arguments to MCP schemas, local-model
      tools, server validation, bridge forwarding, and the child actor.
- [x] Synthesize hit-tested pointer/mouse input, including a multi-step drag,
      and verify real canvas pointer events.
- [x] Add the closed-shadow agent cursor/target overlay with auto-clear and
      explicit cleanup.
- [x] Add `Take over` to the panel and controller; stop, clear approvals and
      overlay, focus the page, and close a full-screen panel.
- [x] Replace agent-supplied upload paths with approval plus native
      `nsIFilePicker`, cancellation handling, and a 5 MB read limit.
- [x] Replace the flat allowed-site list with per-origin allow/deny policies and
      session/persistent scope across panel, controller, settings, and harness.
- [x] Make deny override auto/read-only tools, audit `blocked_by_policy`, and
      ensure sensitive actions cannot be bypassed by action or site memory.
- [x] Add screenshot redaction in viewport, full-page, and element captures and
      report redacted counts to the model.
- [x] Add UI/unit/browser regression coverage and update the UI, security, AI,
      build-verification, progress, and acceptance documents.
- [x] Exercise canvas control, approval/takeover, site deny, screenshot
      redaction, and picker open/cancel in the built browser.

## Verification

```text
Browser chrome   205 passed, 0 failed, 5 todo
Node tests       31/31 passed
Typecheck        passed
Targeted lint    0 errors, 0 warnings
```

Live built-browser smoke:

- Codex read a canvas surface, took a viewport screenshot, clicked the canvas
  center at `(265, 279)`, and the page received `pointerdown`/`pointerup`/`click`.
- A click in `Ask` mode showed the live origin and coordinate approval; `Take
  over` stopped the task and rendered `You have control`.
- A session deny policy blocked a read-only `browser_page_info` call.
- Viewport and full-page screenshots returned three redacted fields with masks in
  the correct positions.
- The native picker opened and cancellation returned `canceled: true` without
  reading a file.

## Remaining manual/release work

- Choose and upload a real file through the native picker end-to-end.
- Add pixel-level redaction for secrets painted into canvas/image/PDF/video and
  cross-origin frames; current redaction is field-level.
- Add keyboard/touch coordinate actions only if real product pages require them.
- Run forced-colors, localization, and accessibility review on the new controls.
- Resolve the clean-build disk/libffi blocker and complete signed packaging in a
  separate release pass. Signed installers, update hosting, publishing, and
  licensing are outside this plan's development scope.
