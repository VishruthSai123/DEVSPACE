# DEVSPACE Changelog

## Unreleased — 2026-12-14 — Agent control and privacy

### Added

- Graphics-surface discovery for canvas, large SVG, embed, and object regions.
- Coordinate browser click, hover, and drag for canvas/WebGL/game/chart pages.
- Visible agent cursor/target overlay and a `Take over` stop-and-focus control.
- Per-site `Allow`/`Deny` policies with session or persistent scope.
- Native file-picker uploads after approval; 5 MB read limit and clean cancel.
- Screenshot redaction for detected password, payment, and sensitive fields.
- Unit/browser coverage and evidence for coordinate input, takeover, site policy,
  native picker open/cancel, and viewport/full-page screenshot redaction.

### Fixed

- Resource Open and Recently opened actions now create and select their tab,
  dismiss the dashboard synchronously, and never leave the dashboard covering a
  loading or unreachable resource tab stuck on `about:blank`.
- Switching to or opening an unlinked project creates and links a native
  workspace automatically instead of showing a dead-end error.
- Dashboard hover states use one neutral subtle surface token and explicit text
  colors; the resource Open button no longer turns light-on-grey when hovered.
- Active project state stays synchronized with the current Zen workspace after
  initialization.

### Changed

- Agent uploads no longer accept a local path as the file source.
- Sensitive approvals no longer offer action or site memory shortcuts.
- Tab ownership and overlay cleanup now clear before task/tab ownership is
  released.
- Saved-resource opens honor the target origin's deny policy.
- Browser mochitest count is 136 passed, 0 failed, 2 todo; unit tests are 24/24.

## Unreleased — 2026-12-09 — DEVSPACE foundation

### Added

- DEVSPACE product configuration, icons and brand asset generator.
- Project model mapped to native Zen workspaces.
- Project dashboard on the blank/new-tab surface.
- Sidebar project switcher.
- Identity manager built on Firefox containers.
- Project resource manager with categories, pinning, ordering, identity-aware
  launch and secure URL validation.
- DEVSPACE actions and project-resource search in Zen's existing command palette.
- Project session snapshots with secret stripping.
- Tab manager with project filtering, duplicate detection, identity badges,
  parking and native unload.
- Bulk inactive-tab actions.
- Redirect-loop warning.
- Preferences for restore/snapshot/unload behavior.
- Schema-versioned local metadata store with backup/corruption recovery.
- Engine-independent unit tests and a browser mochitest.
- Architecture, security, licensing, upstream and release documentation.

### Changed

- Upstream source synchronized to `ecfa19fa`.
- Product source repository and binary identity changed to DEVSPACE.
- Branding assets replaced in release and twilight directories.
- Automatic browser updates disabled until a signed DEVSPACE host exists.
- Zen donation/marketplace UI entry points removed.
- URL-bar contextual identity indicator enabled.
- Installer, startup, release-note and manual-update URLs now point at the
  DEVSPACE fork; upstream Zen share uploads are disabled in this build.
- DEVSPACE surfaces rebuilt on Zen's own design tokens, `message-box` type
  scale, radii, shadows, and icon set.
- Dashboard, project switcher, project dialog, resource cards, tab manager,
  identity manager, snapshots, and toasts use the compact Zen chrome style.
- Project tiles now use clean colored initials/custom glyphs instead of an
  emoji-style icon form field.
- Resource, tool, and action buttons use real Zen icons with consistent hover
  and focus states.
- Removed hard card outlines and excess copy; resource actions reveal on
  hover/focus and the dashboard now has 1200/980/680 px responsive breakpoints.
- Localization brand strings replaced with a repeatable script.
- Dependency overrides for patched cross-spawn, follow-redirects, sharp and yaml.
- Surfer Windows lookup patched post-install.

### Fixed

- Duplicate-tab detection now keeps tabs from different containers/identities
  separate even when the URL matches.
- Dialog action buttons disable while running and re-enable on failure instead
  of allowing duplicate submissions.
- Dashboard and overlay templates now mount correctly in XHTML browser chrome;
  the dashboard keeps its expected element id and all static buttons.
- Refreshed the en-US locale packs; restored the URL bar `Search...`
  placeholder and other missing Zen/Firefox strings.
- Added accessible labels to project color choices and the tab-manager project
  filter, and removed the stray badge separator.

### Verified

- Local Windows x86_64 verification build completed and produced
  `dist/bin/devspace.exe` plus `xul.dll`.
- `zen/tests/devspace` browser mochitest: 17/17 subtests, 0 failures.
- Built-browser acceptance: project, resource, container identity, snapshot,
  tab manager, preferences, and restart persistence.
- Evidence and local build overrides: `DEVSPACE_BUILD_VERIFICATION.md`.

### Known limitations

- Signed installer, Authenticode, MAR/update host, and release LTO build are not
  configured or verified.
- Full upstream test suite and remaining manual acceptance scenarios pending.
- Professional localization review pending.
- Update video asset clearance/replacement pending.
