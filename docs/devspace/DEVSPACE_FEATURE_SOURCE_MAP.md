# DEVSPACE Feature → Source Map

This map records the implementation actually present in this fork. "Reused"
means DEVSPACE calls the upstream facility instead of duplicating it.

## Module A — Branding and product experience

| Capability | Existing source/API | DEVSPACE work | Status |
| --- | --- | --- | --- |
| Application name/vendor | `surfer.json`, `configs/common/mozconfig` | DEVSPACE name, vendor, app ID, binary name, source repo | Implemented |
| Product version/channel | `surfer.json` brands | `1.0.0` release, `1.0.0-dev` developer brand | Implemented, signing pending |
| Icons and logos | `configs/branding/release`, `configs/branding/twilight` | Original SVG mark, generated PNG/ICO/ICNS/BMP assets, scripted | Implemented |
| Browser chrome brand | Surfer brand variables, `src/zen/common/styles/zen-branding.css` | Brand strings resolve to DEVSPACE; dashboard mark | Implemented |
| About surface | `src/zen/about/zen-about.inc.xhtml` | DEVSPACE source/issues links, Zen donation removed | Implemented |
| Installer identity | Surfer/mach packaging, `configs/windows` | DEVSPACE brand applied; Authenticode/NSIS signing not configured | Partial: owner action |
| Support/docs links | about page, settings | Fork repository links; no invented DEVSPACE domain | Implemented |
| Update endpoint | Surfer update host, `prefs/zen/updates.yaml` | Automatic updates disabled until a DEVSPACE host exists | Deferred/blocked |
| New-tab Project Home | Firefox/Zen new-tab surface | `DevSpaceWindow` overlay on blank/new-tab content when `showHomeOnNewTab` is on; explicit launcher tab always works | Implemented |

## Module B — Projects / workspaces

| Capability | Existing source/API | DEVSPACE work | Status |
| --- | --- | --- | --- |
| Project model | Zen workspaces | `projects` metadata with `workspaceId` mapping | Implemented |
| Project list/switch | `gZenWorkspaces.getWorkspaces()`, `changeWorkspaceWithID` | Zen sidebar owns workspace switching; DEVSPACE sidebar button is a Home launcher only | Implemented |
| Create project | `gZenWorkspaces.createAndSaveWorkspace()` | Project dialog verifies workspace, commits metadata transactionally, rolls back on failure | Implemented |
| Rename/icon | `gZenWorkspaces.saveWorkspace()` | Updates native workspace and metadata together | Implemented |
| Description/color/last opened | New metadata | `DevSpaceStore` | Implemented |
| Default identity | Workspace `containerTabId` + container service | Project dialog updates both | Implemented |
| Delete project | `gZenWorkspaces.removeWorkspace()` | Separate Clear project data (keeps workspace) and Delete workspace/project; cookies/history untouched | Implemented |
| Workspace deletion elsewhere | `ZenWorkspaceDataChanged` + `ZenWorkspacesUIUpdate` | Serialized reconciliation: empty project purged, data project archived and hidden from active surfaces; recovery dialog can restore/relink/delete | Implemented |
| Project persistence | Profile JSON | Schema-validated `devspace/state.json` | Implemented |

## Module C — Identity manager

| Capability | Existing source/API | DEVSPACE work | Status |
| --- | --- | --- | --- |
| Create/rename/delete identity | `ContextualIdentityService` | Identity dialogs call native container CRUD | Implemented |
| Icon/color | Container service | Native icon/color lists and values | Implemented |
| Project default identity | Workspace container | Stored identity ID plus `containerTabId` | Implemented |
| Open resource with identity | `gBrowser.addTab({userContextId})` | Resource launch and "Open with" picker | Implemented |
| Tab identity display | Container tab `usercontextid`; native tab styling | Tab manager badges and native container indicator | Implemented |
| Deletion warning | `countContainerTabs`, `closeContainerTabs` | Explicit data-loss warning and confirmation | Implemented |
| Isolation truthfulness | Firefox container semantics | Copy states "not a separate browser profile" | Implemented |

## Module D — Developer resource manager

| Capability | Existing source/API | DEVSPACE work | Status |
| --- | --- | --- | --- |
| Add/edit/remove resource | No equivalent | Store + dialogs | Implemented |
| Name/URL/category/identity/pin/order | No equivalent | Validated metadata schema | Implemented |
| Categories | No equivalent | Source Code, Deployment, Database, Local Development, Documentation, API Tools, AI Tools, Other | Implemented |
| URL safety | Firefox URI APIs/new URL | http/https only, no credentials/tokens, local-only bare hosts | Implemented |
| Launch behavior | `gBrowser.addTab`, system triggering principal | Background/foreground and identity override | Implemented |
| No third-party integrations/tokens | N/A | Only saved URLs are used | Implemented |
| Reorder | No equivalent | Up/down actions with stable sort order | Implemented |

## Module E — Command center

| Capability | Existing source/API | DEVSPACE work | Status |
| --- | --- | --- | --- |
| Existing command palette | `ZenUBActionsProvider`, URL bar command mode | Reused | Implemented upstream |
| DEVSPACE actions in palette | `ZenUBGlobalActions` | Project Home, new project, tabs, identities, snapshots, preferences | Implemented |
| Resource search | Existing provider search | Dynamic project-resource actions with project/category/URL match labels | Implemented |
| Recent resources | No equivalent | Project Home "Recently opened", local timestamps | Implemented |
| Keyboard shortcut | Zen keysets | `Ctrl+Shift+Space` opens Project Home search; URL bar command mode remains | Implemented |
| Project-aware launch | Store + workspace switch | Opens in the resource's project and identity | Implemented |
| Project Home search | Project Home top bar | Filters current project's resources or opens a URL | Implemented |

## Module F — Session snapshots

| Capability | Existing source/API | DEVSPACE work | Status |
| --- | --- | --- | --- |
| Native tab session | Firefox SessionStore / ZenSessionManager | Reused; never rewritten | Implemented upstream |
| Save snapshot | `gBrowser.tabs`, current URI | URL/order/pinned/identity/active hints | Implemented |
| Restore snapshot | `gBrowser.addTab`, `pinTab` | Reopens tabs in native workspace/container | Implemented |
| Secret hygiene | No credentials | Sensitive query keys and fragments stripped from snapshots | Implemented |
| Automatic snapshots | Own controller | On switch + every 2 minutes when enabled | Implemented |
| Last active project | Store setting + workspace API | Restored after session startup | Implemented |
| Crash recovery | Firefox session restoration | Native session remains primary; snapshot optional | Reused |

## Module G — Tab management

| Capability | Existing source/API | DEVSPACE work | Status |
| --- | --- | --- | --- |
| Tab search | Existing URL-bar open-tab provider | Tab manager search + command palette | Implemented |
| Duplicate detection | No equivalent | `groupDuplicateTabs` and close-duplicates action | Implemented |
| Pin/unpin | `gBrowser.pinTab/unpinTab` | Tab manager actions | Implemented |
| Park/restore | No equivalent | Closes tab, stores sanitized URL in restorable list | Implemented |
| Unload/recover | `gBrowser.explicitUnloadTabs` | Reused native unload with confirmation | Implemented |
| Bulk actions | No equivalent | Unload/close inactive; close duplicate groups | Implemented |
| Project filter | Workspace tab attribute | Filter by project/workspace | Implemented |
| Identity display | `usercontextid` | Identity badge per tab | Implemented |
| Recently closed | Firefox SessionStore | Existing browser command retained | Reused |
| Group related tabs | Zen folders / tab groups | Existing browser feature retained; DEVSPACE does not duplicate it | Reused |

## Module H — Resource/memory manager

| Capability | Existing source/API | DEVSPACE work | Status |
| --- | --- | --- | --- |
| Tab counts | `gBrowser.tabs`, pending attr | Project, pinned, loaded/unloaded, parked counts | Implemented |
| Browser memory | `ChromeUtils.requestPerformanceMetrics()` | Sampled content-process total, explicitly labelled | Implemented where exposed |
| Per-tab memory | Not reliably exposed | Not fabricated; no per-tab number shown | Honest limitation |
| Manual unload | Native `explicitUnloadTabs` | Confirmation, unsaved-state warning | Implemented |
| Restoration | SessionStore | Native reload, parked URL restore | Implemented |
| Preferences | Store settings | Auto snapshot, restore last project, unload confirmation | Implemented |
| Aggressive auto-unload | N/A | Not implemented intentionally | Safe default |

## Module I — Navigation/redirect safety

| Capability | Existing source/API | DEVSPACE work | Status |
| --- | --- | --- | --- |
| Safe browsing | Firefox | Preserved | Reused |
| Certificate checks | Firefox/NSS | Preserved | Reused |
| Popups/permissions/downloads | Firefox | Preserved | Reused |
| Destination display | URL bar/site identity | Preserved | Reused |
| Redirect-loop warning | New progress listener | Warns on 5 same-URL navigations in 7 seconds, offers Stop | Implemented |
| OAuth compatibility | URL bar/navigation | No scheme rewriting or blocking; warning is informational | Designed |
| Custom security claims | N/A | None; security documentation is evidence-based | Implemented |

## Tests and verification

| Area | Source |
| --- | --- |
| URL/security/normalization | `tests/devspace/devspace_utils.test.mjs` |
| Workspace mapping/resources | `src/zen/tests/devspace/browser_devspace_store.js` |
| Snapshot secret stripping | same browser test |
| Identity reference repair | same browser test |
| UI/theme/new-tab | Dashboard and core project/resource flows exercised in the local built browser; remaining theme/dialog checks tracked in the progress doc |

## Upstream files modified by DEVSPACE

- `src/zen/moz.build` — adds `devspace` directory.
- `src/browser/base/content/zen-assets.inc.xhtml` — dashboard stylesheet.
- `src/browser/base/content/zen-assets.jar.inc.mn` — dashboard assets.
- `src/browser/base/content/zen-commands.inc.xhtml` — command IDs.
- `src/browser/base/content/zen-keysets.inc.xhtml` — command shortcut.
- `src/zen/common/ZenPreloadedScripts.js` — loads the per-window controller.
- `src/zen/common/modules/ZenStartup.mjs` — initializes DEVSPACE after session restore.
- `src/zen/urlbar/ZenUBGlobalActions.sys.mjs` — DEVSPACE actions.
- `src/zen/urlbar/ZenUBActionsProvider.sys.mjs` — project resource search.
- `src/zen/about/zen-about.inc.xhtml` — DEVSPACE links.
- `src/zen/settings/...` — removed Zen donation/marketplace entry points.
- `src/zen/library/...` — removed Zen donation action.
- `src/zen/common/modules/ZenUpdates.mjs` — removed Zen donation link.
- `src/zen/common/sys/ZenUIMigration.sys.mjs` — DEVSPACE learn-more target.
- `src/zen/library/sections/ZenLibrarySpaceRoutingSection.mjs` — neutral example domain.
- `src/zen/tests/about/browser_about_dialog.js` — DEVSPACE link assertions.
- `src/browser/branding/release/branding.nsi.patch` — installer URLs point at
  the DEVSPACE fork, not Zen.
- `src/browser/branding/release/pref/firefox-branding-js.patch` — startup,
  release-note and update URLs point at the fork with automatic updates off.
- `src/browser/installer/windows/nsis/uninstaller-nsi.patch` — uninstall
  feedback points at the fork tracker.
- `prefs/zen/updates.yaml` — automatic updates disabled pending owner host.
- `prefs/zen/zen-urlbar.yaml` — contextual identity shown.
- `prefs/zen/share.yaml` — upstream Zen share upload endpoint disabled.
- Localization files — DEVSPACE naming via scripted replacement.
- `surfer.json`, `configs/common/mozconfig`, `package.json` — product identity.
- Branding image sets under `configs/branding/release` and `twilight`.
- `src/zen/devspace/devspace.css` — Zen-native DEVSPACE visual layer.
- `docs/devspace/DEVSPACE_UI_SYSTEM.md` — token/icon/component mapping and UI
  verification notes.
