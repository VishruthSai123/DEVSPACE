# DEVSPACE pane layout contract

**Status:** Implemented and verified (2026-12-16)
**Scope:** Zen sidebar/tabs, optional browser sidebar, webpage viewport, DEVSPACE
Project Home overlay, and the DEVSPACE AI pane.

## Problem this replaces

The AI pane used to be inserted flush against the viewport with its right
corners only rounded, while the viewport's right corners were forced square when
AI opened. A negative-margin splitter overlapped both surfaces. The panel was
re-parented between `#zen-tabbox-wrapper` and `#browser` on narrow windows, and
the controller relied on ResizeObserver/timer guards (`160/180/220/250 ms`) to
guess when layout had settled. Project Home used inline JS geometry on every
animation frame while the AI pane independently animated width. That produced
visible jitter, attached panes, and ghost layout state during docked/overlay
switches.

## Geometry contract

### Surfaces

| Surface | Radius | Margin / gutter |
| --- | --- | --- |
| Webpage viewport (`browserSidebarContainer`) | 20 px all four corners | Zen-owned outer spacing |
| Project Home overlay (`.devspace-dashboard`) | same 20 px all four corners | exactly fills viewport pane (`inset: 0`) |
| DEVSPACE AI host (`#devspace-ai-host`) | same 20 px all four corners | 8 px+ gutter from viewport (`--devspace-pane-gap`) |
| AI track (`#devspace-ai-box`) | none (transparent layout track) | owns width + gutter padding |
| AI splitter (`#devspace-ai-splitter`) | hairline only on hover/focus/drag | occupies exactly the gutter; no negative margins |

`--devspace-pane-radius` maps to the page radius (`20px`) and
`--devspace-pane-gap` maps to `max(8px, --zen-element-separation)`. Viewport,
Home, and AI host use the same effective corner radius; no right-corner
zeroing rules remain.

### Layout modes

- **Docked:** `availableWidth - gap - 320 >= 480` (at least 480 px remains for
  the viewport). The AI track is a flex sibling after the viewport:
  - `track width = panel width + gap`;
  - `padding-inline-start = gap`;
  - host fills the remaining panel width;
  - splitter is absolutely positioned across the gutter (`right =
    panel width`, `width = gap`).
- **Overlay:** when fewer than 480 px would remain, the same stable DOM node
  becomes an absolute card inside `#zen-tabbox-wrapper` with 8 px insets on the
  right/top/bottom, all four corners rounded, and a modal-surface shadow. The
  viewport does not resize and the splitter is hidden.
- **Closed:** docked closes by animating track width and padding to 0 together;
  overlay closes by fading/translating the card. The layout mode classes stay
  attached until the transition completes, then reset to `closed`.
- **Fullscreen / narrow:** no DOM reparenting. The AI box remains a child of
  `#zen-tabbox-wrapper` in every mode; the previous fullscreen `.is-fullscreen`
  rules and parent swaps are removed.

### State machine

Controller states: `closed`, `docked`, `overlay`; open transition uses
`is-transitioning` on the box and wrapper. `transitionend` finishes the state
(260 ms safety fallback only), and a transition token prevents stale callbacks
from firing after a quick close/reopen.

- Opening adds mode classes while collapsed, forces one reflow, then removes
  `is-collapsed` on the next animation frame.
- Closing adds `is-collapsed` and hides the splitter, then resets mode classes
  only after the transition completes.
- Width changes during pointer/keyboard resize set a single
  `--devspace-ai-width` variable consumed by the track and splitter. Transitions
  are disabled while pointer-resizing.
- Window resizing clamps the **display** width to keep the 480 px viewport
  floor but does not overwrite the saved preference; restoring window width
  restores the requested panel width.
- `prefers-reduced-motion` disables all pane transitions.

### Isolation from Zen sidebar/tabs

DEVSPACE no longer mutates `zen-has-empty-tab`, `zen-sidebar-expanded`, or calls
`gZenVerticalTabsManager.toggleExpand()` from Home/AI layout paths. Opening,
closing, or resizing the AI pane does not expand, collapse, or move Zen's
sidebar, tabs, or workspaces. Project Home fills its viewport container with CSS
`inset: 0`; the old per-frame JS bounds writer and layout observers are removed.

## Implementation map

- `src/zen/devspace/ai/DevSpaceAIController.sys.mjs`
  - docked/overlay state machine, stable parent, transition lifecycle,
    `transitionend` + token, width persistence/clamping, splitter keyboard/pointer
    handling, no reparenting, no sidebar mutations.
- `src/zen/devspace/devspace.css`
  - pane tokens, track/gutter host, four-corner styling, absolute splitter in the
    gutter, overlay card, reduced-motion rules, removal of right-zeroing and old
    fullscreen media overrides.
- `src/zen/devspace/DevSpaceWindow.sys.mjs`
  - stable mount in `#zen-tabbox-wrapper`; removal of `#syncDashboardBounds`,
    ResizeObserver bounds writes, and `#syncCompactSidebar` mutations.
- `src/zen/tests/devspace/browser_devspace_store.js`
  - geometry, gutter, corner, parent stability, overlay, sidebar-state
    stability, close restoration, and existing resize/keyboard coverage.

## Verification

Browser suite: **205 passed, 0 failed, 5 todo** (210 subtests, 211 checks).

New/updated browser assertions cover:

- Four equal 20 px corners on the AI host, Project Home, and webpage viewport.
- Docked gutter edge alignment: splitter spans exactly the gutter between
  viewport right and AI host left; hit width equals the gutter; full pane height.
- Viewport/Home and AI pane top/bottom alignment.
- Project Home bounds equal the viewport rect while AI is docked.
- Stable `#zen-tabbox-wrapper` parent across open, close, and overlay switch.
- Overlay mode keeps an outer right/top/bottom gutter and equal corners.
- Opening/closing AI does not change Zen sidebar/empty-tab attributes.
- Closing restores the original viewport width within 1.5 px and keeps corner
  definitions for the next open.

Built-app geometry audit (1485x893 preview window):

```text
viewport right = 1150   splitter = 1150..1158   AI host = 1158..1478
gutter = 8 px           all pane corners = 20 px
host/top/bottom = viewport top/bottom (39..885)
narrow overlay window: host inset 8 px from wrapper top/bottom/right
```

## Contract

See `DEVSPACE_VOICE.md` and `DEVSPACE_VOICE_AGENT_PLAN.md` for the browser-only
voice workflow contract and evidence. The root-level voice HUD is a stable
absolute child of `#zen-tabbox-wrapper`; it does not reparent, shift layout, or
mutate Zen sidebar state. It defaults to the bottom-right of the viewport when
AI is closed/docked and bottom-left when AI is an overlay.

## Non-goals / deferred

- No visual redesign of Zen's native workspace sidebar or browser sidebar-box;
  they retain Zen's own styling and spacing.
- No animation of the viewport content itself beyond the flex width change; the
  browser content and Home overlay reflow together in one CSS pass.
