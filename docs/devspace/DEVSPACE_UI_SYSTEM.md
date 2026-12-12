# DEVSPACE UI System

DEVSPACE does not ship a second design language. Its surfaces use the same
tokens, typography, icon set, radii, and interaction states as the Zen browser
chrome. The rest of the browser remains Zen/Firefox; this document covers the
DEVSPACE dashboard, project switcher, dialogs, lists, and action buttons.

## Sources audited

- `src/zen/common/styles/zen-theme.css` — color generation and chrome surfaces
- `src/zen/common/styles/zen-tokens.css` — spacing, size, radius, type, opacity
- `src/zen/common/styles/zen-buttons.css` — button/accent behavior
- `src/zen/common/styles/zen-single-components.css` — compact chrome patterns
- `src/zen/library/zen-library.css` — library rows, cards, empty states
- `src/zen/settings/zen-settings-window.css` — `message-box`, panel structure
- `engine/browser/themes/shared/zen-icons/` — nucleo, selectable, SF icon sets

## Design tokens

| Purpose | Token |
| --- | --- |
| Page background | `--devspace-bg` (`#0a0d11` dark, `#f7f8fa` light) |
| Sidebar / fields | `--devspace-sidebar` (`#0e1217` dark, `#f1f3f6` light) |
| Card surface / hover | `--devspace-card`, `--devspace-card-hover` |
| Border / strong border | `--devspace-border`, `--devspace-border-strong` |
| Accent / accent ink | `--devspace-accent`, `--devspace-accent-ink` |
| Active/focus highlight | `--devspace-highlight` (`#7dd3c7`) |
| Typography | Inter, Segoe UI Variable Text, Segoe UI, system-ui |
| Spacing | 32 px content padding; 16/12/8 px component spacing |
| Radii | 10 px cards, 7 px controls, 8 px icon tiles, 6 px rows |
| Sidebar width | 232 px (`--devspace-sidebar-width`) |
| Top bar height | 64 px (`--devspace-topbar-height`) |
| Recent column | 280 px on wide screens |
| Shadow | `--devspace-shadow` |
| Muted text | `--devspace-muted` (`#8d98a5` dark, `#66717d` light) |

The dashboard defines the `--devspace-*` aliases with `light-dark()`. The dark
side uses `#0a0d11` page, `#0e1217` sidebar, `#12171d` cards, `#222a33` borders,
`#e8edf2` text, and `#8d98a5` muted text. The light side uses the equivalent
neutral scale. Primary actions use the reference's high-contrast neutral fill
(dark ink on light, light ink on dark). The single cool teal highlight
(`#7dd3c7`) is reserved for active and focus states; primary actions stay
neutral.

## Component mapping

| DEVSPACE surface | Zen pattern |
| --- | --- |
| Dashboard top bar | 64 px row: breadcrumb, search field, AI action, primary action |
| Project sidebar | 232 px rail with 12 px padding: 28 px brand mark, 38 px project rows, New project, identity footer |
| Project header | 36 px project glyph beside a 24 px title; badges beneath; actions align right |
| Content area | 32 px padding; flexible resources column + 280 px recent panel on wide screens |
| Resource cards | compact 10 px card, 28 px neutral category tile, URL and identity rows, Open button |
| Resource menu | pin and overflow actions in the card header; overflow opens an action dialog |
| Tool grid | four equal columns on wide screens, two at 1100 px, one at 760 px |
| Buttons | 7 px controls; primary actions use the high-contrast neutral fill |
| Icon buttons | 26 px controls, 7 px radius, contrast hover, 14–16 px icon |
| AI sidebar | native flex sibling, 380 px default (320–560 px draggable), 300–340 px tablet, full-screen narrow |
| Project switcher | anchored popup panel with 8 px rows and a native select |
| Dialogs | 10 px card surface, 7 px fields/buttons, hairline header/footer |
| Lists | 1 px rows with hover tint |
| Toasts | compact Zen surface with `--zen-box-shadow-glow` |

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

- `src/zen/devspace/devspace.css` contains the legacy rules followed by the
  compact refinement layer. The final layer is the authoritative visual system.
- `src/zen/devspace/DevSpaceWindow.sys.mjs` uses `DOMParser` for static chrome
  fragments, `zenIcon()` for action icons, and `projectDisplayGlyph()` for
  initials. The resource overflow button reuses the existing action dialog and
  preserves identity, ordering, edit, and delete behavior.
- `DevSpaceWindow.#mountAISidebar()` creates `#devspace-ai-splitter` and
  `#devspace-ai-box` at runtime and appends them to the top-level `#browser`
  flex row. The panel is mounted in `#devspace-ai-host`, so it participates in
  the native layout instead of floating over the page.
- Dashboard and overlay markup are XHTML-safe and keep their expected ids for
  tests and toolbar integration.
- Layout containers use `box-sizing: border-box`, so the 232 px sidebar, 64 px
  top bar, and 32 px content padding are exact rather than content-box sums.
- The dashboard measures the browser content area at runtime. The AI sidebar is
  a flex sibling of `#zen-appcontent-wrapper`; opening it reduces the content
  area and the dashboard width, and closing it restores both. No dashboard
  padding or overlay workaround is used.
- Responsive rules use container queries on the dashboard's actual width, so the
  project rail collapses and the page reflows when the browser sidebar, AI
  sidebar, compact mode, or window size changes.
- Resize and sidebar-state observers update the dashboard bounds and the AI
  sidebar mode. This prevents clipping and horizontal scrolling.

## Verified

- Light and dark dashboard renders were inspected in the built browser at
  1440×900; the reference palette is the dark presentation.
- Live geometry at 1440×900 uses a 232 px project sidebar, 64 px top bar, 32 px
  content padding, a flexible resources column, a 280 px recent column, and four
  equal tool columns.
- The dashboard was rechecked at 900 px and 680 px window widths: the sidebar
  collapses to a 72 px icon rail, the recent panel stacks below resources, tool
  cards wrap to two then one column, the resource card stacks its actions, and
  no horizontal scrolling or clipping occurs.
- The browser sidebar was expanded at 980 px. The dashboard moved to the
  sidebar’s right edge, its rail collapsed to 72 px, and the page remained fully
  visible; collapsing the browser sidebar expanded the dashboard automatically.
- Activating Zen compact mode on the dashboard clears the empty-tab guard that
  kept the sidebar pinned open and collapses the expanded sidebar, so the
  original compact-mode toggle slides the sidebar fully to the left instead of
  leaving it stuck.
- The AI sidebar was inspected at desktop, tablet, and mobile widths. Desktop
  docking shrinks the content viewport, the splitter resizes 320–560 px with the
  pointer and arrow keys and persists the width, tablet keeps a 300–340 px
  docked pane, and narrow windows switch to a full-screen surface. Closing
  restores the content width.
- The compact radii were inspected on the dashboard, resource/tool rows, project
  rows, buttons, fields, badges, project switcher, edit dialog, and confirmation
  surfaces. The former global 40 px / pill rounding pass is gone.
- The resource overflow menu was opened in the built browser and exposes Open
  with another identity, Move up, Move down, Edit, and Remove.
- Project dialog, project switcher, tab manager, identity manager, resource
  cards, and tool cards were inspected after the revamp.
- `zen/tests/devspace` is green: 64/64 subtests.
- Screenshots: `docs/devspace/assets/devspace-dashboard.png` (dark 1440),
  `devspace-dashboard-light.png` (light 1440),
  `devspace-dashboard-900.png`, `devspace-dashboard-680.png`,
  `devspace-dashboard-tablet.png`, `devspace-ai-tablet.png`,
  `devspace-ai-mobile.png`, `devspace-settings-data.png` (data/recovery
  controls), and `devspace-compatibility.png` (compatibility report).

Still required for a release: accessibility audit, localization review,
high-contrast/forced-colors pass, and keyboard-only acceptance of every dialog.

## Production refinement

- The project page uses a 232 px project sidebar, a 64 px top bar, 32 px content
  padding, and a flexible resources column with a 280 px recent column on wide
  screens. The dashboard is sized to the native browser content area, so the
  layout follows the real viewport instead of a fixed mock canvas.
- Type is compact and typography-led: a 24 px project title, 13 px section
  headings, and 11–13 px body/meta text. The interface avoids oversized hero
  copy and marketing placeholders.
- Surfaces use compact radii: 10 px cards, 7 px controls, 8 px icon tiles, and
  6 px short rows. Circles remain circular. The former global 40 px / pill
  rounding pass has been removed.
- The dark palette uses `#0a0d11` background, `#0e1217` sidebar, `#12171d`
  cards, `#222a33` borders, `#e8edf2` text, `#8d98a5` muted text, and one cool
  teal highlight (`#7dd3c7`) for active and focus states. Primary actions stay
  neutral and high-contrast.
- Project colors are theme-aware: darker slate/teal/amber/blue/purple/rose/
  green/orange values in light mode and the original pastels in dark mode.
- Resource actions are always reachable: pin and overflow stay visible in the
  card header, Open stays visible in the footer, and overflow opens a labeled
  action dialog instead of crowding the URL row.
- Dashboard copy is reduced to counts and short labels. Placeholder marketing
  copy and architecture explanations were removed from primary surfaces.
- Breakpoints: 1280 px (content grid stacks), 1100 px (sidebar collapses to a
  72 px icon rail and tools wrap to two columns), 760 px (top bar wraps,
  resource cards stack, tools become one column), and 560 px (narrow icon rail
  and stacked project title).
- The AI assistant is a native right-side browser sidebar, not a floating
  overlay. It is a flex sibling of the browser content area, so opening it
  shrinks the webpage and dashboard instead of covering them. Desktop width is
  380 px by default (320–560 px, draggable); tablet uses a fixed 300–340 px
  pane; narrow windows switch to a full-screen AI surface.
- The docked AI sidebar begins below the browser top bar. The window controls
  and titlebar span above it, and the AI header uses a 22 px top inset so its
  logo and actions clear the window controls. The docked panel has 14 px left
  corners; the webpage view and dashboard use a 20 px outer radius.
- Inter is first in the font stack with Segoe UI Variable/Segoe UI/system
  fallbacks; no webfont is downloaded and no global UI scaling is applied.
- The final dashboard evidence is the 1440×900 dark capture in
  `docs/devspace/assets/devspace-dashboard.png`; light and responsive captures
  are in the same folder.

## Text and accessibility audit

Every visible DEVSPACE button, link, input, select, and textarea was audited in
the built browser. Missing names were fixed for project color radio controls
and the tab-manager project filter. Icon-only actions retain `title` and
`aria-label` tooltips. The browser URL bar placeholder (`Search...`) and other
Zen strings were restored by refreshing the en-US locale pack through
`npm run l10n:packs` (now part of `npm run import`).
