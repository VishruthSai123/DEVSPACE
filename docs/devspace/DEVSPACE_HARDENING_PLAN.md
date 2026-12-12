# DEVSPACE Production Hardening Plan

Updated: 2026-12-12

This plan covers the production-hardening items that are not release
infrastructure (installer, signing, update host, legal review). Those release
items remain tracked in `DEVSPACE_PROGRESS.md`.

## Principles

- DEVSPACE metadata is local-first and separate from Firefox session data.
- Resource URLs and snapshots never store credentials or fragments.
- Native browser behavior is preserved rather than reimplemented.
- Destructive actions preserve a timestamped backup first.
- Every new state field is validated and migratable.

## Phase 1 - State migration, recovery, export/import

Status: implemented.

- Schema version is now **2**.
- Version 1 and unversioned files are normalized and migrated in place.
- The raw pre-migration file is copied to
  `state.pre-migration-v<version>-<timestamp>.json`.
- Recovery metadata tracks startup, clean shutdown, crash count, and whether a
  recovery action is pending.
- An unclean shutdown increments the crash count and schedules a recovery
  snapshot on the next dashboard initialization.
- `state.json` corruption still preserves a `state.corrupt-*.json` copy and
  falls back to `state.backup.json`.
- Settings exposes Export, Import, Restore backup, Reset, and Compatibility
  actions.
- Export produces `{ format: "devspace-state", schemaVersion, exportedAt,
  state }` with no recovery runtime metadata.
- Import validates through `normalizeState`, creates missing container
  identities by name, remaps imported workspace mappings to current workspaces
  by name, remaps snapshot/parked-tab container IDs, and backs up the current
  metadata before replacing it.
- Reset preserves a timestamped backup, clears metadata, and lets the existing
  workspace reconciliation re-adopt current workspaces as empty projects.

## Phase 2 - Snapshot restore and crash recovery

Status: implemented.

- Restore validates the project/workspace before touching tabs.
- The current project tabs are snapshotted as `pre-restore` before any close.
- New tabs are opened first; old tabs are closed only after at least one new tab
  opens successfully.
- Missing containers fall back to the default identity and are reported.
- Failed URLs are skipped and counted instead of aborting the whole restore.
- Active-tab index is mapped through the actual restored tabs.
- After an unclean shutdown, the next dashboard initialization saves a
  `crash-recovery` snapshot when project tabs are available.

## Phase 3 - Parked-tab restore

Status: implemented.

- Single restore validates the project, workspace, URL, and container before
  opening.
- The parked record is removed only after a tab opens successfully.
- Missing containers fall back to the default identity with a warning.
- Added **Restore all** for the current tab-manager filter.
- Bulk restore groups entries by project, switches workspace once per project,
  keeps failed entries, and reports restored/failed counts.

## Phase 4 - Native tab unload

Status: implemented.

- Uses `gBrowser.explicitUnloadTabs` when available.
- Falls back to `gBrowser.discardBrowser` and browser-level discard.
- Waits for the native `pending` tab state before claiming success.
- Refuses selected, closing, pending, or unsupported tabs.

## Phase 5 - Resource drag-and-drop ordering

Status: implemented.

- Resource cards are draggable when no filter is active.
- Drop above/below a card inserts at that position.
- Dragging from card buttons is disabled so Open/Pin/Menu keep working.
- Reordering persists through `DevSpaceStore.reorderResources`.
- Up/down ordering remains available from the overflow menu and for keyboard
  users.
- Filtered views disable drag-and-drop so hidden resources are not reordered
  unintentionally.

## Phase 6 - Browser compatibility

Status: implemented as native-backed behavior plus a compatibility report.

- OAuth/SSO: resources open with the selected container `userContextId`; popup
  and opener behavior remains native Firefox behavior.
- Downloads: native Firefox download manager; DEVSPACE does not intercept.
- Popups and permissions: native Firefox prompts/blocking; DEVSPACE does not
  override.
- Extensions: shared native extension system; the report shows the active count.
- Private windows: DEVSPACE initialization and metadata writes are disabled.
- Multi-window: the store is shared and broadcasts changes; recovery restore is
  only scheduled when a single normal window is starting.
- Two-container isolation: the compatibility report requires at least two
  native containers and exposes the count.
- Diagnostics report state schema, load source, corruption recovery, clean
  shutdown, crash count, containers, native unload support, and window count.

## Phase 7 - Verification

Status: in progress.

- Existing unit/browser tests now cover schema migration, recovery
  normalization, settings defaults, resource ordering, export/import, parked
  tabs, and native unload state.
- A forced close incremented `crashCount`; a normal
  `Services.startup.quit` did not increment it, confirming clean-shutdown
  marking.
- The built preview migrated v1 metadata to v2 and displayed both Data &
  recovery and the compatibility report.
- Remaining manual acceptance: real OAuth provider in two containers, download
  and popup smoke tests, extension enable/disable, private-window behavior, and
  a forced-crash restart.
- Those manual checks do not require new DEVSPACE core code; they validate
  preserved native paths.

## Evidence

- `docs/devspace/assets/devspace-dashboard.png` — final dashboard
- `docs/devspace/assets/devspace-settings-data.png` — schema, migration, and
  data/recovery controls
- `docs/devspace/assets/devspace-compatibility.png` — containers, native
  browser paths, private windows, unload support, and window count
- `docs/devspace/assets/devspace-dashboard-sidebar-open.png` — sidebar-aware
  layout

## Not covered by this plan

- Installer/NSIS packaging
- Authenticode and MAR signing
- Update host and release channels
- Release LTO build, WASI SDK, symbols
- Legal/trademark/privacy approval
- Accessibility and localization sign-off
