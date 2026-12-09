# DEVSPACE Repository Audit

Audit date: 2026-12-09

## Upstream and fork facts

| Item | Value |
| --- | --- |
| Upstream repository | `https://github.com/zen-browser/desktop` |
| Upstream default branch | `dev` |
| Audited upstream commit | `ecfa19fae0aeb3ff1028c1f69f79d73367d94026` |
| Audited upstream date | 2026-12-09 02:09:12 +0100 |
| Latest upstream release at audit time | `1.25.1b`, published 2026-12-05 |
| Repository license | Mozilla Public License 2.0 (`LICENSE`) |
| Active fork | `VishruthSai123/DEVSPACE` |
| Fork default branch after setup | `main` |
| Upstream remote | `upstream` |
| Fork remote | `origin` |
| Firefox base version | `162.0` (`surfer.json`, candidate build 1) |
| Pinned Rust toolchain | `1.95.0` (`rust-toolchain.toml`) |
| Node pin | 22 (`.nvmrc`) |
| Python pin | 3.11 (`.python-version`); local audit used 3.12.4 |
| Tracked files at sync | 3,285 |
| Zen source files | 1,465 under `src/zen` |

The working branch during implementation is `feature/devspace-foundation`, based
on `develop` at the audited upstream commit. `dev` mirrors upstream.

## Build and packaging architecture

- `npm run download` asks Surfer to download the Firefox source release and
  extract it into `engine/`. The engine is ignored by Git.
- `npm run import` applies the Firefox patches kept in `src/browser/`,
  `src/toolkit/`, and other `src/<module>/*.patch` files, then copies Zen's
  overlay files from `src/zen`.
- `src/**/*.patch` are file-level patches generated from `engine/`. Local changes
  to Firefox source must be exported back into patches; editing only `engine/`
  is not a durable change.
- `configs/common/mozconfig` and `configs/windows/mozconfig` generate the final
  mozconfig. Branding directory and binary name come from `surfer.json` and
  Surfer configuration.
- `npm run build` runs the full Gecko build. `npm run build:ui` is the
  JavaScript/UI fast path after a first complete build.
- Windows releases are built in upstream CI by cross-compiling from Ubuntu with
  Wine and a Windows SDK root. A local Windows build requires Visual Studio C++
  tooling, Windows SDK, MozillaBuild, 7-Zip, Rust, and Python.
- Installers and update MAR files are produced by Surfer/mach. Signing
  credentials and an update hostname are not present in this repository.

## Important source trees

| Path | Responsibility |
| --- | --- |
| `src/zen/spaces/` | Zen workspace model, UI, switching, creation, workspace locks, swipe navigation |
| `src/zen/sessionstore/` | Zen session manager and cross-window sync, layered over Firefox SessionStore |
| `src/zen/tabs/` | Pinned tab manager, tab renamer, vertical-tab styles |
| `src/zen/settings/` | Zen settings window and container settings UI |
| `src/zen/common/` | Startup, preloaded scripts, UI manager, shared styles, components manifest |
| `src/zen/urlbar/` | Zen URL-bar controller and the existing command/quick-action providers |
| `src/browser/base/content/` | browser.xhtml patches, Zen includes, commands, shortcut sets, sidebar icons |
| `src/browser/components/` | Firefox component patches, including sessionstore and preferences |
| `prefs/zen/` | Preference defaults in YAML, converted into Firefox prefs by tooling |
| `locales/` | Zen and Firefox localization resources |
| `configs/branding/` | Product icons and branding assets |
| `src/zen/tests/` | Browser mochitests and test harness entry points |
| `tests/` | Engine-independent Node tests added by DEVSPACE |

## Existing browser functionality reused

### Workspaces

`src/zen/spaces/ZenSpaceManager.mjs` owns:
- workspace UUIDs and names
- active workspace state
- creation (`createAndSaveWorkspace`)
- switching (`changeWorkspace`, `changeWorkspaceWithID`)
- deletion (`removeWorkspace`)
- per-workspace tab organization
- workspace/container interaction

`src/zen/spaces/ZenSpace.mjs` owns the workspace strip, pinned/normal tab
sections, and indicator UI. `ZenSpaceCreation.mjs` owns the creation form.

DEVSPACE uses `workspaceId = workspace.uuid` as the only mapping key. It does
not persist workspace tab lists or write project fields into Zen's session
objects.

### Containers / identities

`toolkit/components/contextualidentity/ContextualIdentityService.sys.mjs`
(upstream Firefox component) provides:
- `getPublicIdentities()`
- `create(name, icon, color)`
- `update(userContextId, name, icon, color)`
- `remove(userContextId)`
- `countContainerTabs()` and `closeContainerTabs()`
- color/icon metadata and site-data deletion through Firefox's clear-data
  service

Zen's settings expose the same service in
`src/zen/settings/sections/ZenSettingsContainers.mjs`.

Containers isolate site storage by origin attributes. They are not separate
browser profiles. DEVSPACE UI and documentation state this explicitly.

### Sessions

`src/zen/sessionstore/ZenSessionManager.sys.mjs` and Firefox
`SessionStore.sys.mjs` own tab/window session persistence. DEVSPACE saves only
lightweight project snapshots: sanitized URLs, titles, pinned state, tab order,
identity container IDs, and timestamps. It does not serialize cookies, form
values, passwords, or the Firefox session file.

### Tabs and unloading

Zen's workspace manager already uses `gBrowser.explicitUnloadTabs()` for
workspace unloading. DEVSPACE's tab manager reuses this native method instead of
calling process-level APIs or inventing its own memory model.

### Command palette

`src/zen/urlbar/ZenUBActionsProvider.sys.mjs` searches workspace and extension
actions. `ZenUBGlobalActions.sys.mjs` defines the available actions. The URL bar
enters command mode from an empty new-tab input. DEVSPACE adds static actions and
a project-resource source to this existing provider rather than creating a
second keyboard registry.

### Security primitives

Firefox/Zen continue to own:
- safe browsing
- certificate validation
- process sandboxing
- popup blocking
- permission prompts
- download safety
- private browsing
- extension isolation
- CSP and privileged API separation

## Existing gaps and risks found

1. **No product update host.** The upstream configuration refers to Zen update
   services. DEVSPACE currently disables automatic updates rather than sending
   checks to a third party. A signed update service is an owner-controlled
   release blocker.
2. **No code-signing credentials.** Windows Authenticode and MAR signing are not
   configured in this environment.
3. **Surfer Windows dependency issue.** Surfer 1.14.9 invokes
   `where.exe git.exe` as one command string; the security-fixed cross-spawn
   7.1.1 quotes it literally. DEVSPACE adds a reproducible post-install patch
   (`scripts/patch-surfer.mjs`) to pass the arguments separately, allowing the
   patched cross-spawn package to remain in use.
4. **Zen-hosted services and trademarks.** Visible Zen donation links and the
   settings entry to the Zen Mods marketplace were removed. Upstream comments
   and internal identifiers still contain Zen names; they are not product
   branding. The localization bundle has been rebranded with
   `scripts/apply_devspace_brand.py`.
5. **Cross-platform verification.** The primary target is Windows. This
   environment does not include a macOS or Linux verification host.
6. **Upstream UI tests.** DEVSPACE tests were added, but the complete upstream
   mochitest suite and full browser build must be run after the engine is
   bootstrapped.
7. **Localization quality.** The automated brand substitution keeps product
   naming consistent but is not a professional translation pass. Non-English
   copy should be reviewed before commercial release.

## Build/test architecture observed

- CI pull-request workflow: npm install, typecheck, macOS localization check,
  download/bootstrap/import, then lint.
- `npm test` wraps `scripts/run_tests.py`, which executes mochitests through the
  engine's `mach test`.
- `npm run typecheck` uses vendored Gecko types and needs no engine.
- `npm run test:devspace` is an engine-independent Node test for the DEVSPACE
  validation/normalization layer.
- The new browser mochitest is under `src/zen/tests/devspace/` and is picked up
  by `scripts/run_tests.py` like other directories.

## Baseline status

At audit time the environment had Visual Studio 2022 C++ tools, Windows SDK
10.0.22621, Rust 1.100.1, Node 22.14.0, Python 3.12.4, MozillaBuild, 7-Zip, and
the MozillaBuild MSYS2 environment. The Firefox 162.0 source archive was being
extracted when this audit was written. Windows SDK 10.0.26100 was later
installed because the sandbox requires it; the current outcome is recorded in
`DEVSPACE_BASELINE_BUILD.md` and must not be assumed successful.
