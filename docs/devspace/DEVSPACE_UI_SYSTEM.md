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
| Page background | `--zen-colors-tertiary` |
| Surface / hover | `--zen-color-contrast-10` |
| Border | `--zen-colors-border` |
| Accent | `--zen-primary-color`, `--zen-accent-button-background` |
| Typography | `font: message-box`, `--zen-font-size-*` |
| Spacing | `--zen-space-*` |
| Radii | `--zen-border-radius-*` |
| Shadow | `--zen-box-shadow-glow` |
| Muted text | `color-mix(in srgb, currentColor 55%, transparent)` |

DEVSPACE-specific aliases (`--devspace-*`) are now mappings onto those tokens,
not a separate palette. Light/dark is handled with `light-dark()` and the
browser's `color-scheme`.

## Component mapping

| DEVSPACE surface | Zen pattern |
| --- | --- |
| Dashboard header | compact chrome toolbar: 40 px row, hairline border, 12 px type |
| Project rail | library sidebar rows: 32 px, 8 px radius, contrast hover |
| Project hero | compact title row, 34 px avatar tile, 22 px heading |
| Resource cards | library cards: 1 px border, 10 px radius, icon tile, hover tint |
| Tool cards | 2×2 library tiles with 28 px icon tiles |
| Buttons | Zen secondary contrast buttons; primary uses the Zen accent |
| Icon buttons | 28 px, 6 px radius, contrast hover, 15 px icon |
| Project switcher | anchored popup panel with 8 px rows and a native select |
| Dialogs | `--zen-in-content-dialog-background`, 14 px radius, hairline header/footer |
| Lists | 1 px rows with hover tint; actions appear on hover |
| Toasts | compact Zen surface with `--zen-box-shadow-glow` |

## Icons

Resource categories and actions use the real Zen icon paths:

- Resource categories: `selectable/code.svg`, `selectable/globe.svg`,
  `library.svg`, `selectable/terminal.svg`, `selectable/book.svg`, `link.svg`,
  `sparkles.svg`, `selectable/folder.svg`
- Tools: `tab.svg`, `container-tab.svg`, `history.svg`, `search-glass.svg`
- Actions: `plus.svg`, `menu.svg`, `close.svg`, `pin.svg` / `unpin.svg`,
  `arrow-up.svg`, `arrow-down.svg`, `edit-theme.svg`, `trash.svg`,
  `open.svg`, `container-tab.svg`, `arrow-rotate-anticlockwise.svg`, `chevron.svg`

Project tiles use a compact colored initial (or an existing custom glyph), which
avoids fake emoji pickers and keeps workspace metadata separate from DEVSPACE
presentation.

## Implementation

- `src/zen/devspace/devspace.css` contains the legacy rules followed by the
  Zen-native layer; the final layer is the authoritative visual system.
- `src/zen/devspace/DevSpaceWindow.sys.mjs` uses `DOMParser` for static chrome
  fragments, `zenIcon()` for action icons, and `projectDisplayGlyph()` for
  initials.
- Dashboard and overlay markup are XHTML-safe and keep their expected ids for
  tests and toolbar integration.

## Verified

- Light and dark dashboard renders were inspected in the built browser.
- Project dialog, project switcher, tab manager, identity manager, resource
  cards, and tool cards were inspected after the revamp.
- `zen/tests/devspace` remains green: 17/17 subtests.
- Screenshot: `docs/devspace/assets/devspace-dashboard.png`.

Still required for a release: accessibility audit, localization review,
high-contrast/forced-colors pass, and keyboard-only acceptance of every dialog.

## Production refinement

- Cards and tool tiles are borderless surface fills; outlines are reserved for
  section separators and inputs.
- Secondary actions are revealed on hover/focus in resource cards; Open and pin
  remain always visible.
- Dashboard copy is reduced to counts and short labels. Placeholder marketing
  copy and architecture explanations were removed from primary surfaces.
- Breakpoints: 1200 px (compact rail/search), 980 px (rail becomes horizontal),
  680 px (single-column cards, full-width dialogs).
- Buttons are grouped by intent: primary action left, secondary icon actions
  right, ghost Edit/Snapshot actions in the project header.
- The final dashboard evidence is the 1440x800 dark capture in
  docs/devspace/assets/devspace-dashboard.png.

## Text and accessibility audit

Every visible DEVSPACE button, link, input, select, and textarea was audited in
the built browser. Missing names were fixed for project color radio controls
and the tab-manager project filter. Icon-only actions retain `title` and
`aria-label` tooltips. The browser URL bar placeholder (`Search...`) and other
Zen strings were restored by refreshing the en-US locale pack through
`npm run l10n:packs` (now part of `npm run import`).
