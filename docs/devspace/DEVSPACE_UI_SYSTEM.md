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
| Page background | `--devspace-bg` |
| Sidebar / fields | `--devspace-sidebar` |
| Card surface / hover | `--devspace-card`, `--devspace-card-hover` |
| Border / strong border | `--devspace-border`, `--devspace-border-strong` |
| Accent / accent ink | `--devspace-accent`, `--devspace-accent-ink` |
| Typography | Inter, Segoe UI Variable Text, Segoe UI, system-ui |
| Spacing | `--zen-space-*` where a matching token exists |
| Radii | 40% square tiles, 40 px cards/panels, pill controls and inputs |
| Shadow | `--devspace-shadow` |
| Muted text | `--devspace-muted` |

The dashboard's final reference layer defines the `--devspace-*` aliases with
`light-dark()`: the dark side uses the approved reference palette exactly
(`#0c1015` page, `#11171d` sidebar, `#171f27` cards, `#2a3540` 1 px borders),
while the light side uses the equivalent neutral scale. Primary actions use the
reference's light neutral fill (`#d9dfe4`) with `#0c1015` ink, and icon tiles
use a neutral surface instead of a blue tint. Other DEVSPACE surfaces keep
mapping onto Zen theme tokens.

## Component mapping

| DEVSPACE surface | Zen pattern |
| --- | --- |
| Dashboard top bar | fixed 78 px row: breadcrumb, search field, primary action |
| Project sidebar | fixed 256 px rail with 24 px padding: white 32 px brand mark, 50 px project rows, New project, identity footer |
| Project header | 48 px project glyph beside a 28 px title; metadata directly under the title; actions align right |
| Content area | 48 px padding; flexible resources column + 24 px gap + 304 px recent panel |
| Resource cards | 164 px tall, 40 px corners, 44 px neutral category tile, URL and identity rows, Open button |
| Resource menu | pin and overflow actions in the card header; overflow opens an action dialog |
| Tool cards | four equal-width 126 px tiles with 12 px gaps, 40 px corners |
| Buttons | pill controls; primary actions use the reference light neutral `#d9dfe4` with `#0c1015` ink |
| Icon buttons | 26 px card controls, 40% radius, contrast hover, 15 px icon |
| Project switcher | anchored popup panel with 8 px rows and a native select |
| Dialogs | reference card surface, 40 px corners, pill fields/buttons, hairline header/footer |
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
  Zen-native layer and the final reference-layout layer. The last layer is the
  authoritative visual system.
- `src/zen/devspace/DevSpaceWindow.sys.mjs` uses `DOMParser` for static chrome
  fragments, `zenIcon()` for action icons, and `projectDisplayGlyph()` for
  initials. The resource overflow button reuses the existing action dialog and
  preserves identity, ordering, edit, and delete behavior.
- Dashboard and overlay markup are XHTML-safe and keep their expected ids for
  tests and toolbar integration.
- Layout containers use `box-sizing: border-box`, so the 256 px sidebar, 78 px
  top bar, and 48 px content padding are exact rather than content-box sums.
- The dashboard measures the browser content area at runtime. If the Zen
  sidebar overlays the tabbox, the dashboard starts at the sidebar’s right edge
  instead of underneath it. Responsive rules use container queries on the
  dashboard’s actual width, so the project rail collapses and the page reflows
  when the browser sidebar opens or closes.
- Resize and sidebar-state observers update the dashboard bounds when the
  browser sidebar, compact mode, or window size changes. This prevents the
  sidebar from clipping the project page and avoids horizontal scrolling.

## Verified

- Light and dark dashboard renders were inspected in the built browser at
  1440×900; the reference palette is the dark presentation.
- Live geometry at 1440×900 measured 256 px sidebar, 78 px top bar, 48 px content
  padding, 500.6 px flexible resources column, 24 px gap, 304 px recent panel,
  164 px resource card, four equal 198.15 px tool columns with 12 px gaps, and
  126 px tool cards.
- The dashboard was rechecked at 900 px and 680 px window widths: the sidebar
  collapses to a 72 px icon rail, the recent panel stacks below resources, tool
  cards wrap to two then one column, the resource card stacks its actions, and
  no horizontal scrolling or clipping occurs.
- The browser sidebar was expanded at 980 px to reproduce the overlap bug. The
  dashboard moved to the sidebar’s right edge, its rail collapsed to 72 px, and
  the page remained fully visible; collapsing the browser sidebar expanded the
  dashboard automatically.
- Activating Zen compact mode on the dashboard now clears the empty-tab guard
  that kept the sidebar pinned open and collapses the expanded sidebar, so the
  original compact-mode toggle slides the sidebar fully to the left instead of
  leaving it stuck. Evidence: `devspace-dashboard-sidebar-open.png`.
- The 40% rounding pass was inspected on the dashboard, resource/tool cards,
  project rows, buttons, fields, badges, project switcher, edit dialog, and
  confirmation surfaces. Square tiles remain squircle-shaped and dots/swatches
  remain circular.
- The resource overflow menu was opened in the built browser and exposes Open
  with another identity, Move up, Move down, Edit, and Remove.
- Project dialog, project switcher, tab manager, identity manager, resource
  cards, and tool cards were inspected after the revamp.
- `zen/tests/devspace` remains green: 28/28 subtests.
- Screenshots: `docs/devspace/assets/devspace-dashboard.png` (dark 1440),
  `devspace-dashboard-light.png` (light 1440),
  `devspace-dashboard-900.png`, `devspace-dashboard-680.png`,
  `devspace-dashboard-sidebar-open.png` (browser sidebar expanded),
  `devspace-settings-data.png` (data/recovery controls), and
  `devspace-compatibility.png` (compatibility report).

Still required for a release: accessibility audit, localization review,
high-contrast/forced-colors pass, and keyboard-only acceptance of every dialog.

## Production refinement

- The project page follows the approved reference geometry: 256 px project
  sidebar, 78 px breadcrumb bar, 48 px main padding, a project header with the
  48 px project glyph beside a 28 px title, metadata directly beneath the title,
  and actions aligned right.
- The workspace uses a flexible resources column, a 24 px gap, and a 304 px
  recent panel. Resource cards are 164 px tall. Tool cards are equal-width,
  126 px tall, with 12 px gaps.
- Type is compact: 28 px project title, 18 px section headings, and 12–13 px
  body/meta text.
- Cards, dialogs, panels, and rows use 40 px corners; buttons, inputs, badges,
  and short rows are pill-shaped. Square brand/project/resource/recent tiles and
  26 px card controls use a literal 40% radius. Circles (identity dots and color
  swatches) remain circular.
- The dark palette uses the exact reference values: `#0c1015` background,
  `#11171d` sidebar, `#171f27` cards, `#2a3540` 1 px borders, and light neutral
  `#d9dfe4` primary actions with `#0c1015` ink. Brand marks, project icons,
  resource tiles, and recent tiles are neutral rather than blue-tinted.
- Resource actions are always reachable: pin and overflow stay visible in the
  card header, Open stays visible in the footer, and overflow opens a labeled
  action dialog instead of crowding the URL row.
- Dashboard copy is reduced to counts and short labels. Placeholder marketing
  copy and architecture explanations were removed from primary surfaces.
- Breakpoints: 1280 px (recent panel stacks below resources at 304 px),
  1100 px (sidebar collapses to a 72 px icon rail, tools wrap to two columns),
  760 px (top bar wraps, resource cards stack, tools become one column), and
  560 px (narrow icon rail and stacked project title).
- Inter is first in the font stack with Segoe UI Variable/Segoe UI/system
  fallbacks; no webfont is downloaded and no global UI scaling is applied.
- The final dashboard evidence is the 1440×900 dark capture in
  `docs/devspace/assets/devspace-dashboard.png`.

## Text and accessibility audit

Every visible DEVSPACE button, link, input, select, and textarea was audited in
the built browser. Missing names were fixed for project color radio controls
and the tab-manager project filter. Icon-only actions retain `title` and
`aria-label` tooltips. The browser URL bar placeholder (`Search...`) and other
Zen strings were restored by refreshing the en-US locale pack through
`npm run l10n:packs` (now part of `npm run import`).
