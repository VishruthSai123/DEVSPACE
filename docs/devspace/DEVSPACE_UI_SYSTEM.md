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
| Radii | 8 px controls, 10–12 px cards, 14 px project glyph |
| Shadow | `--devspace-shadow` |
| Muted text | `--devspace-muted` |

The dashboard's final reference layer defines the `--devspace-*` aliases with
`light-dark()`: the dark side uses the approved reference presentation
(`#0c1015` page, `#11171d` sidebar, `#171f27` cards, `#b6ddf4` primary), while
the light side uses the equivalent neutral scale. Other DEVSPACE surfaces keep
mapping onto Zen theme tokens. No palette is hardcoded to a single scheme.

## Component mapping

| DEVSPACE surface | Zen pattern |
| --- | --- |
| Dashboard top bar | fixed 78 px row: breadcrumb, search field, primary action |
| Project sidebar | fixed 256 px rail: brand, project rows, New project, identity footer |
| Project header | 56 px project glyph, 36 px title, identity/count badges, Edit/Snapshot/More |
| Content area | 48 px padding; resources and recently opened share a two-column grid |
| Resource cards | 12 px radius, 48 px category tile, URL and identity rows, Open button |
| Resource menu | pin and overflow actions in the card header; overflow opens an action dialog |
| Tool cards | four-up grid, 132 px tiles, icon/chevron top and label/count bottom |
| Buttons | Zen secondary contrast buttons; primary actions use the pale accent |
| Icon buttons | 28 px, 7–8 px radius, contrast hover, 15 px icon |
| Project switcher | anchored popup panel with 8 px rows and a native select |
| Dialogs | `--zen-in-content-dialog-background`, 14 px radius, hairline header/footer |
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

## Verified

- Light and dark dashboard renders were inspected in the built browser at
  1440×900; the reference palette is the dark presentation.
- The dashboard was rechecked at 900 px and 680 px window widths: the sidebar
  becomes a horizontal project strip, panels stack, cards reflow, and all
  primary controls remain visible.
- The resource overflow menu was opened in the built browser and exposes Open
  with another identity, Move up, Move down, Edit, and Remove.
- Project dialog, project switcher, tab manager, identity manager, resource
  cards, and tool cards were inspected after the revamp.
- `zen/tests/devspace` remains green: 17/17 subtests.
- Screenshots: `docs/devspace/assets/devspace-dashboard.png` (dark 1440),
  `devspace-dashboard-light.png` (light 1440),
  `devspace-dashboard-900.png`, and `devspace-dashboard-680.png`.

Still required for a release: accessibility audit, localization review,
high-contrast/forced-colors pass, and keyboard-only acceptance of every dialog.

## Production refinement

- The project page follows the approved reference geometry: 256 px project
  sidebar, 78 px breadcrumb bar, 48 px main padding, a project header with
  metadata and actions, resources beside recently opened, and four tool tiles.
- Cards use a single hairline border with a 12 px radius and quiet hover tint.
  Outlines are reserved for cards, inputs, and section separators.
- Resource actions are always reachable: pin and overflow stay visible in the
  card header, Open stays visible in the footer, and overflow opens a labeled
  action dialog instead of crowding the URL row.
- Dashboard copy is reduced to counts and short labels. Placeholder marketing
  copy and architecture explanations were removed from primary surfaces.
- Breakpoints: 1200 px (tighter content padding and tool gaps), 1100 px
  (sidebar becomes a horizontal project strip), 760 px (top bar wraps, resource
  cards stack, tools become one column).
- Inter is first in the font stack with Segoe UI Variable/Segoe UI/system
  fallbacks; no webfont is downloaded.
- The final dashboard evidence is the 1440×900 dark capture in
  `docs/devspace/assets/devspace-dashboard.png`.

## Text and accessibility audit

Every visible DEVSPACE button, link, input, select, and textarea was audited in
the built browser. Missing names were fixed for project color radio controls
and the tab-manager project filter. Icon-only actions retain `title` and
`aria-label` tooltips. The browser URL bar placeholder (`Search...`) and other
Zen strings were restored by refreshing the en-US locale pack through
`npm run l10n:packs` (now part of `npm run import`).
