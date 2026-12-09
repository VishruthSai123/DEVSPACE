# DEVSPACE Changelog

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
- Localization brand strings replaced with a repeatable script.
- Dependency overrides for patched cross-spawn, follow-redirects, sharp and yaml.
- Surfer Windows lookup patched post-install.

### Fixed

- Duplicate-tab detection now keeps tabs from different containers/identities
  separate even when the URL matches.
- Dialog action buttons disable while running and re-enable on failure instead
  of allowing duplicate submissions.

### Known limitations

- Full browser build/test in progress.
- Workspace relink dialog delivered; see progress.
- Browser installer signing/update host not configured.
- Professional localization review pending.
- Update video asset clearance/replacement pending.
