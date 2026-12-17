# DEVSPACE UI System

DEVSPACE uses Zen's live chrome theme as its single color source. Dashboard
surfaces, overlays, and the AI sidebar map directly to the same `--zen-*` theme
variables as the browser, so light/dark mode, the user's accent, canvas,
toolbar, and theme mods update DEVSPACE in place. Layout, typography, radii,
spacing, and motion remain DEVSPACE-owned. The rest of the browser remains
Zen/Firefox; this document covers DEVSPACE Project Home, dialogs, lists, AI
sidebar, and action buttons.

## Sources audited

- `src/zen/devspace/devspace.css` — authoritative DEVSPACE tokens and surfaces
- `src/zen/common/styles/zen-theme.css` — color generation and chrome surfaces
- `src/zen/common/styles/zen-tokens.css` — spacing, size, radius, type, opacity
- `src/zen/common/styles/zen-buttons.css` — button/accent behavior
- `src/zen/common/styles/zen-single-components.css` — compact chrome patterns
- `src/zen/library/zen-library.css` — library rows, cards, empty states
- `src/zen/settings/zen-settings-window.css` — panel structure and typography
- `engine/browser/themes/shared/zen-icons/` — nucleo, selectable, SF icon sets

## Design tokens

| Purpose | Token |
| --- | --- |
| Page canvas | `--devspace-bg` → `--zen-main-browser-background` |
| Toolbar / top bar | `--devspace-toolbar` → `--zen-main-browser-background-toolbar` |
| Sidebar / rail | `--devspace-sidebar` → `--zen-colors-secondary` |
| Card surface | `--devspace-card` → a mix of `--zen-colors-tertiary`, `--zen-colors-secondary`, and theme text |
| Card hover | `--devspace-card-hover` → card lifted with theme text |
| Border / strong border | `--devspace-border` → `--zen-colors-border`; `--devspace-border-strong` → `--zen-colors-border-contrast` |
| Text | `--devspace-text` → `--toolbox-textcolor`, falling back to `--zen-colors-primary-foreground` |
| Muted text | `--devspace-muted` → theme text mixed with transparent |
| Selection / focus | `--devspace-highlight` → `--zen-accent-button-color`, falling back to `--zen-primary-color` |
| Creation / AI action | `--devspace-create` → `--in-content-primary-button-background`; ink → `--in-content-primary-button-text-color` |
| Semantic status | green/amber/red status tokens remain semantic; they are not remapped to the user accent |
| Typography | Inter, Segoe UI Variable Text, Segoe UI, system-ui |
| Type scale | 11 / 12 / 13.5 / 14 / 16 / 20 / 26 px; weights 450/550/600 |
| Spacing | 4 / 8 / 12 / 16 / 24 / 32 px (`--devspace-space-1` … `--devspace-space-6`) |
| Radii | 6 / 8 / 10 / 14 / 18 / 20 px (`--devspace-radius-xs` … `--devspace-radius-page`); 999 px only for semantic status pills and composer controls, 50% only for circles |
| Sidebar width | 72 px compact Space rail (`--devspace-sidebar-width`) |
| Top bar height | 64 px content + 22 px titlebar inset = 86 px (`--devspace-topbar-height`, `--devspace-titlebar-inset`) |
| Center width | 960 px max, auto margins (`--devspace-content-max`) |
| Recent column | 280 px on wide screens |
| Shadow | `--devspace-shadow-card` for surfaces and `--devspace-shadow-popover` for menus, dialogs, and toasts |
| Motion | 120 ms popovers/dialogs, 160 ms AI sidebar, one functional spinner |
| Muted text | `--devspace-muted` → theme text mixed with transparent |

The color block is a mapping layer, not a second palette. It contains no
`color-scheme` override: DEVSPACE inherits the browser's light/dark scheme, and
every color token references the live Zen custom properties. The fallback values
in the `var()` chains only apply when a DEVSPACE surface is detached from the
browser chrome. Changing the Zen accent, canvas, toolbar, theme mode, or a theme
mod updates the dashboard, overlays, and AI sidebar without JavaScript color
syncing. Selection and focus use the user's accent; creation and AI send actions
use Zen's contrast-adjusted accent button; general primary buttons remain
neutral bordered cards.

## Component mapping

| DEVSPACE surface | Zen pattern |
| --- | --- |
| Dashboard top bar | 86 px total: 22 px titlebar inset + 64 px row with DEVSPACE mark, `Project home` context, resource/URL jump, AI action, New project |
| Project Home | one project-focused surface for the active workspace; Zen's sidebar owns workspace switching; no duplicate rail or switcher |
| Project header | 36 px project glyph beside a 26 px title; badges beneath; actions align right |
| Content area | 24 px padding, 1120 px max width, auto margins; flexible resources column + 304 px Project Pulse column on wide screens |
| Resources empty | single solid 18 px card with globe tile, copy, and GitHub / Vercel / localhost / Custom URL actions |
| Resource cards | flat 14 px row card, 28 px neutral category tile, URL and identity rows, bordered Open button; hover uses the shared subtle `--devspace-card-hover` surface and keeps explicit text ink, with the Open button switching to the card surface and a distinct `--devspace-border-hover`; clicking Open/Recent immediately hides the dashboard and selects the resource tab |
| Resource menu | pin and overflow actions in the card header; overflow opens an action dialog |
| Project Pulse | right column with Recently opened, Workspace card (tabs, identity, snapshots, latest restore), and AI activity |
| Buttons | 10 px controls at 32–34 px height; general primary actions are neutral bordered cards, creation and AI send use Zen's accent button |
| Icon buttons | 26–30 px controls, 8–10 px radius, contrast hover, 14–16 px icon |
| AI sidebar | stable flex dock in `#zen-tabbox-wrapper`; 360 px default (320–560 px draggable), 20 px all four corners, 8 px+ gutter from the viewport, 54 px header in overlay / 86 px docked header; one stable parent; no reparenting; fixed content height with internal transcript scroller and pinned composer; 160 ms ease width/opacity transition; overlay card below 480 px remaining viewport |
| Agent page overlay | closed-shadow fixed overlay above page content; magenta pointer arrow, target outline, and `DEVSPACE · action` pill; `pointer-events: none`; 1700 ms auto-clear; no page CSS inheritance |
| Voice HUD | stable absolute child of `#zen-tabbox-wrapper`; 44 px orb idle, compact capsule while listening/working/error, `Needs you` capsule for approval/handoff; 20 px card radius, 8 px+ gutter, existing card/border/shadow/accent tokens; draggable and clamped inside the wrapper; bottom-right of viewport when AI is closed/docked, bottom-left when AI is an overlay |
| Project switcher | removed; Zen's workspace sidebar and command palette own switching |
| Dialogs | 18 px card surface; 520 px standard, 680 px wide; 10 px fields/buttons; soft header/footer hairline |
| Lists | 1 px rows with hover tint |
| Toasts | flat card with the shared popover shadow |

## Icons

Resource categories and actions use the real Zen icon paths:

- Resource categories: `selectable/code.svg`, `selectable/globe.svg`,
  `library.svg`, `selectable/terminal.svg`, `selectable/book.svg`, `link.svg`,
  `sparkles.svg`, `selectable/folder.svg`
- Tools: `tab.svg`, `container-tab.svg`, `history.svg`, `search-glass.svg`
- Actions: `plus.svg`, `menu.svg` (resource overflow), `close.svg`, `pin.svg` /
  `unpin.svg`, `arrow-up.svg`, `arrow-down.svg`, `edit-theme.svg`, `trash.svg`,
  `open.svg`, `container-tab.svg`, `arrow-rotate-anticlockwise.svg`,
  `chevron.svg`, `arrow-right.svg`

Project tiles use a compact colored initial (or an existing custom glyph), which
avoids fake emoji pickers and keeps workspace metadata separate from DEVSPACE
presentation.

## Implementation

- `src/zen/devspace/devspace.css` defines the authoritative token block first.
  Component rules consume those tokens; there is no second palette or radius
  theme layered on top of the dashboard.
- `src/zen/devspace/DevSpaceWindow.sys.mjs` uses `DOMParser` for static chrome
  fragments, `zenIcon()` for action icons, and `projectDisplayGlyph()` for
  initials. The resource overflow button reuses the existing action dialog and
  preserves identity, ordering, edit, and delete behavior.
- `DevSpaceWindow.#mountAISidebar()` creates `#devspace-ai-splitter` and
  `#devspace-ai-box` at runtime as stable children of `#zen-tabbox-wrapper`. The
  panel is mounted in `#devspace-ai-host`, which is the rounded AI card; the box
  is a transparent track that owns panel width plus gutter padding.
- The AI track uses one width variable (`--devspace-ai-width`) shared with the
  absolutely positioned gutter splitter. Width and left padding animate together
  over 160 ms; transitions are disabled while dragging; reduced motion is
  instant. No DOM reparenting occurs in docked or overlay modes.
- When docked, the AI host is height-constrained by `#zen-tabbox-wrapper`; the
  transcript owns the scroll and the composer stays pinned at the bottom, so a
  long task cannot grow the tab. `#devspace-ai-box.is-overlay` becomes an
  absolute card inset 8 px from the right/top/bottom of the content area.
- Dashboard and overlay markup are XHTML-safe and keep their expected ids for
  tests and toolbar integration.
- Layout containers use `box-sizing: border-box`, so the 72 px rail, 86 px
  top bar, and 24 px content padding are exact rather than content-box sums.
- Project Home is absolutely positioned with `inset: 0` inside the viewport
  tabbox. It reflows in the same paint pass as the viewport when the AI pane
  resizes; no inline JS bounds or ResizeObserver geometry writes are used.
- Responsive rules use container queries on the dashboard's actual width, so
  Project Home reflows when the browser sidebar, AI sidebar, compact mode, or
  window size changes.
- Pane geometry is defined in `DEVSPACE_PANE_LAYOUT.md`; layout observers and
  JS dashboard bounds were removed to eliminate frame jitter.

## Verified

- Light and dark dashboard renders were inspected in the built browser using
  the actual Zen light and dark profiles. The surfaces matched the Zen canvas
  (`rgb(235, 235, 235)` light, `rgb(27, 27, 27)` dark), the Zen toolbar, the
  user accent (orange light profile, navy dark profile), and the theme text
  colors.
- A browser test injects a custom Zen canvas, toolbar, and accent on the
  document root and verifies that the DEVSPACE dashboard background, top bar,
  card surface, and creation action update live from those variables.
- DEVSPACE does not set its own `color-scheme`; it inherits the browser's
  light/dark scheme, so a Zen theme-mode switch updates dashboard and AI
  surfaces without a page reload.
- Live geometry at 1440×900 uses a compact 72 px Space rail, an 86 px top bar
  (64 px content + 22 px titlebar inset), 24 px content padding, a 960 px
  centered content column, a flexible resources column, a 280 px recent column,
  and a 2×2 tool-card grid.
- The dashboard was rechecked at 985 px and 500 px window widths: the rail
  stays compact at 985 px and hides at 500 px; the breadcrumb opens the project
  switcher; the omnibox stays usable; the top bar wraps at 560/380 px; tool
  cards stay 2×2 at 985 px and stack to one column at 500 px; and no horizontal
  scrolling or clipping occurs.
- The browser sidebar was expanded at 980 px. The dashboard moved to the
  sidebar’s right edge, its rail collapsed to 72 px, and the page remained fully
  visible; collapsing the browser sidebar expanded the dashboard automatically.
- Activating Zen compact mode on the dashboard clears the empty-tab guard that
  kept the sidebar pinned open and collapses the expanded sidebar, so the
  original compact-mode toggle slides the sidebar fully to the left instead of
  leaving it stuck.
- The AI sidebar was inspected at desktop, tablet, and mobile widths. Desktop
  docking shrinks the content viewport over 160 ms with an 8 px gutter; the
  splitter resizes 320–560 px with the pointer and arrow keys and persists the
  width; all four corners of the viewport, Home, and AI host match at 20 px.
  Narrow windows switch to a stable overlay card with 8 px outer insets and no
  DOM reparenting. Closing restores the content width.
- The former compact-sidebar mutation (`zen-has-empty-tab` / `toggleExpand`) was
  removed from Home/AI layout; opening AI no longer changes Zen sidebar state.
- The radius scale was inspected on the dashboard, resource/tool rows, project
  rows, buttons, fields, badges, project switcher, edit dialog, settings dialog,
  and confirmation surfaces. The former global 40 px / pill rounding pass is
  gone, and every remaining radius is on the 6/8/10/14/18/20 px scale or is a
  semantic 999 px status pill / 50% circle.
- The resource overflow menu was opened in the built browser and exposes Open
  with another identity, Move up, Move down, Edit, and Remove.
- Project dialog, project switcher, tab manager, identity manager, resource
  cards, and tool cards were inspected after the revamp.
- `zen/tests/devspace` is green: 205 passed, 0 failed, 5 todo, including
  resource Open hiding Project Home while the new tab is still loading, removal
  of the duplicate rail/switcher/tool grid, external workspace-delete archive,
  archive recovery, create rollback, and new-tab preference.
- Dashboard hover states were normalized: one neutral 96/4 card-hover tint,
  explicit text colors on every row/tool/button, a readable Open button hover
  (dark ink on the card surface with a distinct border), smooth 120 ms color
  transitions, and no `transition: all` artifacts. Evidence:
  `devspace-dashboard-hover.png`. In the built browser, Vercel and Supabase
  loaded from the Open button, and an unreachable Localhost resource opened a
  separate tab without the dashboard covering it.
- The agent page cursor/target overlay and screenshot redaction were inspected on
  a live canvas sandbox. Evidence:
  `devspace-agent-canvas-overlay.png`, `devspace-screenshot-redaction.png`, and
  `devspace-screenshot-redaction-full.png`.
- The `Take over` row, site-policy add form, allow/deny badges, and session/
  persistent scope labels were inspected in the docked AI panel.
- Screenshots: `docs/devspace/assets/devspace-dashboard.png` (dark 1440),
  `devspace-dashboard-light.png` (light 1440),
  `devspace-dashboard-tablet.png` (985),
  `devspace-dashboard-tablet-light.png`,
  `devspace-dashboard-mobile.png` (500),
  `devspace-dashboard-mobile-light.png`, `devspace-ai-empty.png` (docked AI),
  `devspace-ai-light.png`, `devspace-ai-tablet.png`,
  `devspace-ai-tablet-light.png`, `devspace-ai-mobile.png`,
  `devspace-ai-mobile-light.png`, `devspace-ai-chat-scroll.png`,
  `devspace-project-switcher.png`, `devspace-new-project.png`,
  `devspace-settings-data.png` (data/recovery controls),
  `devspace-dashboard-hover.png` (resource Open hover state), and
  `devspace-compatibility.png` (compatibility report).

Still required for a release: accessibility audit, localization review,
high-contrast/forced-colors pass, and keyboard-only acceptance of every dialog.

## Production refinement

- The project page uses a compact 72 px Space rail, an 86 px top bar (64 px
  content plus a 22 px titlebar inset), 24 px content padding, a 960 px centered
  content column, and a flexible resources column with a 280 px recent column on
  wide screens. The dashboard is sized to the native browser content area, so
  the layout follows the real viewport instead of a fixed mock canvas.
- Type is compact and typography-led: a 26 px page title, 20 px dialog title,
  16 px section heading, 14 px body, 13.5 px compact body, 12 px meta, and
  11 px captions. Weights are limited to 450/550/600, copy is sentence case,
  and tracking is neutral.
- Surfaces use one radius scale: 6 / 8 / 10 / 14 / 18 / 20 px. Cards use 14 px,
  10 px controls, 8-10 px rows, 18 px dialogs, and a 20 px page. Only semantic
  status pills use 999 px; circles use 50%. The former global 40 px / pill
  rounding pass and the mixed 6/7/9/12/18 px values have been removed.
- The color system is Zen-derived: canvas and toolbar use the live Zen
  background tokens, the rail uses `--zen-colors-secondary`, cards are a lifted
  mix of `--zen-colors-tertiary` and theme text, borders use
  `--zen-colors-border`, text uses `--toolbox-textcolor`, selection uses the
  user accent, and creation/send actions use Zen's contrast-adjusted accent
  button. Semantic status colors remain green/amber/red.
- Project colors are theme-aware: darker slate/teal/amber/blue/purple/rose/
  green/orange values in light mode and the original pastels in dark mode.
- The top bar omnibox filters resources as you type and opens a normalized
  HTTP(S) URL on Enter with the Space default identity. The old resource-only
  filter has been removed; the same field serves both search and URL entry.
- The first-resource state is a single solid card with a globe tile and four
  real quick-connect actions. The header Add action and resource filter are
  hidden only when the Space has no resources; the populated state keeps the
  filter and resource rows. Quick-connect opens the existing dialog with a
  prefilled name, URL, and category; it never creates a resource silently.
- Project tools are a 2×2 grid of bordered surface cards with a 28 px icon tile,
  label, meta, and chevron. The flat divider row has been removed.
- Resource actions are always reachable: pin and overflow stay visible in the
  card header, Open stays visible in the footer, and overflow opens a labeled
  action dialog instead of crowding the URL row.
- Dashboard copy is reduced to counts and short labels. Placeholder marketing
  copy and architecture explanations were removed from primary surfaces.
- Breakpoints: 1100 px (main grid stacks; Project Pulse becomes two columns),
  760 px (top bar compacts, hero stacks, resource cards stack, Pulse becomes one
  column, recovery rows stack), 560 px (top bar wraps controls, the omnibox takes
  a full row, and primary resource action spans the row), and 380 px (top bar
  wraps without clipping).
- The AI assistant is a stable right-side browser dock, not a floating overlay.
  It is a flex sibling of the viewport inside `#zen-tabbox-wrapper`; opening it
  shrinks the viewport instead of covering it. Desktop width is 360 px by
  default (320–560 px draggable), 20 px all four corners with an 8 px+ gutter;
  below 480 px remaining viewport width it becomes a stable overlay card inset
  8 px from the content edges.
- The docked AI sidebar begins below the browser top bar. The window controls
  and titlebar span above it, and the Project Home top bar and AI header share
  the same 86 px total height and 22 px inset. The AI host is an independent
  rounded pane with a real gutter; the splitter occupies exactly that gutter.
  Opening/closing animates one track width (including gutter) plus opacity over
  160 ms; dragging disables transitions; reduced motion is immediate.
- The AI welcome block is vertically centered when the transcript is empty.
  Quick-start actions are bordered cards, and the composer keeps the real
  provider, model, and approval controls on one line without clipping.
- While an agent task runs, a 14 px `Take over` row sits above the composer with
  a pulsing accent dot and a bordered 8 px action. The Context sheet's policy
  card uses a 20 px outer radius, 8 px controls, and the same caption type as
  the rest of the panel. Sensitive approvals hide the memory actions, so the
  only choices are `Allow once`/`Choose file…` and `Deny`.
- Inter is first in the font stack with Segoe UI Variable/Segoe UI/system
  fallbacks; no webfont is downloaded and no global UI scaling is applied.
- The final dashboard evidence is the 1440×900 dark capture in
  `docs/devspace/assets/devspace-dashboard.png`; light, tablet (985 px), mobile
  (500 px), AI, project-switcher, new-project, and settings captures are in the
  same folder.

## Text and accessibility audit

Every visible DEVSPACE button, link, input, select, and textarea was audited in
the built browser. Missing names were fixed for project color radio controls
and the tab-manager project filter. Icon-only actions retain `title` and
`aria-label` tooltips. The browser URL bar placeholder (`Search...`) and other
Zen strings were restored by refreshing the en-US locale pack through
`npm run l10n:packs` (now part of `npm run import`).


## Agent workspaces: handoff, Flow, receipt, and memory views

- The AI panel keeps one surface and one Zen token system. New secondary views are
  Receipts & checkpoints (proof timeline, Flow library, checkpoint drafts) and
  Project memory (cited search, export/delete).
- Human handoff uses the existing card geometry with a Private badge: Take over,
  Hand back, and Cancel. Taking over focuses page content without closing the
  panel; values entered by the person are never rendered into the transcript.
- Flow review shows steps, side-effect markers, inputs/secret slots, editable JSON,
  Run, Export, and Delete. Receipts show verification, approvals, handoffs,
  artifacts, telemetry, and a copyable proof timeline.
- AI settings uses the same bordered card, row, field, and action geometry as
  context/site policies. Provider readiness badges are semantic; setup commands
  use the monospace token; limits use a two-column grid that collapses to one
  column below 520 px. Custom engine rows reuse the domain-row radius.
- All panels inherit live Zen light/dark tokens and the existing 20px page-radius
  system; no separate agent palette or radius scale was introduced.

## Voice browser agent HUD

- The `Agent | Voice` modebar uses the same bordered card, compact controls,
  status route label, and live theme inheritance as the rest of the AI panel.
- The voice HUD mounts once in `#devspace-voice-root`, a stable absolute child
  of `#zen-tabbox-wrapper`; it never reparents, shifts layout, or changes Zen
  sidebar/tab attributes. Default positioning avoids the docked AI gutter and
  switches to the viewport's bottom-left when AI is an overlay.
- States are driven by real session data: orb when idle, listening/working/error
  capsule with audio-level bars and display-only partial transcripts, and a
  `Needs you` capsule for approvals/handoffs. Only actual controls receive
  pointer events; drag clamps to the wrapper and saves normalized coordinates.
- Audio-level updates are coalesced into one animation frame; reduced motion
  disables HUD/control transitions. No decorative pulse, shimmer, or glow is
  used.

## Project Home layout

- The dashboard was replaced by one project-focused Project Home surface. The
  72 px Space rail, project-switcher popover, filler tool grid, and command
  center card were removed. Zen's sidebar is the only workspace switcher; the
  DEVSPACE sidebar button is a single Home launcher.
- Top bar: DEVSPACE mark + `Project home` context, resource/URL jump field,
  AI toggle, and New project action.
- Main grid: resource board on the left; Project Pulse column on the right.
- Project Pulse contains Recently opened, a bordered Workspace card with rows
  for Tabs, Identity, and Snapshots, a Latest snapshot restore strip, and an
  AI activity card showing project-scoped receipts and saved Flow count.
- Empty state distinguishes "No project for this workspace" from "No active
  workspace" and offers New project plus Archived projects when recovery data
  exists.
- Archived projects open in a recovery dialog with Restore, Relink, and Delete
  actions; destructive project actions distinguish Clear project data from
  Delete workspace.
- Responsive behavior: below 1100 px the main grid stacks and Pulse becomes a
  two-column row at wider tablet sizes; below 760 px Pulse returns to a single
  column and recovery rows stack.
- Evidence screenshots predating this redesign remain historical; the browser
  mochitest and built-app smoke check assert the removed rail/panel/tool grid
  and the new Project Home controls.
