<!--
   - This Source Code Form is subject to the terms of the Mozilla Public
   - License, v. 2.0. If a copy of the MPL was not distributed with this
   - file, You can obtain one at http://mozilla.org/MPL/2.0/.
   -->

<p align="left">
  <img src="./src/zen/devspace/assets/devspace-mark.svg" width="88px" alt="DEVSPACE" />
</p>

# DEVSPACE

**Your entire development world. One browser.**

DEVSPACE is a developer-focused desktop browser built on the Zen Browser fork of
Firefox. It keeps Firefox's networking, sandboxing, extension, session and
profile foundations, and adds a project-first layer around Zen's native
workspaces and Firefox's native container identities.

This repository is the active DEVSPACE fork. It is not an official Zen Browser
release and uses its own product identity.

## What this build adds

- **Projects** mapped one-to-one to native Zen workspaces.
- **Identities** mapped to Firefox Multi-Account Containers.
- **Resources** for GitHub, Vercel, Supabase, localhost, docs, API tools and AI
  tools, stored locally as validated HTTP(S) URLs.
- **DEVSPACE dashboard** on the new-tab surface with projects, pinned and recent
  resources, identity assignment, and project actions.
- **Resource search** in Zen's existing command palette.
- **Session snapshots** of tab URLs, order, pinned state and identity hints;
  never cookies, passwords, form values or authorization tokens.
- **Tab manager** with project filtering, duplicate detection, identity display,
  parking and native tab unloading where Gecko exposes it.
- **Resource counts and hosted-by-the-browser memory measurements** where the
  build makes them available. Unsupported metrics are shown as unavailable.

The browser itself remains Zen/Firefox. DEVSPACE does not introduce Electron,
WebView2, a second browser engine, or a parallel tab/workspace engine.

## Platform status

- Windows x86_64 is the primary target. A local unsigned verification build
  and the DEVSPACE browser mochitest (17/17 subtests) passed on 2026-12-11; see
  `docs/devspace/DEVSPACE_BUILD_VERIFICATION.md`.
- macOS and Linux follow upstream compatibility and are not release-qualified by
  this repository yet.
- Commercial signing, an update host, and final legal review require owner
  credentials and resources; see `docs/devspace/DEVSPACE_PROGRESS.md`.

## Development

Read the official Zen build instructions and use the templates in `configs/`:

```powershell
npm ci
npm run init
npm run build
npm start
```

`npm run import` refreshes the en-US locale packs after applying source
patches. This is required for the URL bar placeholder and other localized
browser text; run it before `npm run build` when source locales change.

For JavaScript-only changes after a first build:

```powershell
npm run build:ui
```

The upstream remote is `https://github.com/zen-browser/desktop.git`; the fork is
`origin`. Do not merge upstream directly into `main`.

Useful checks:

```powershell
npm run typecheck
npm test
npm run lint
```

The expected base engine is pinned in `surfer.json` and `rust-toolchain.toml`.
See `docs/devspace/` for the repository audit, feature map, architecture,
data model, security notes, licensing checklist and upstream strategy.

## Licensing and attribution

DEVSPACE is built on Zen Browser and Firefox, both under the Mozilla Public
License 2.0. Existing copyright notices and MPL-covered files are retained. The
new DEVSPACE source files in this repository carry MPL-2.0 headers.

See [LICENSE](./LICENSE), [THIRD_PARTY_NOTICES.md](./THIRD_PARTY_NOTICES.md)
and [docs/devspace/DEVSPACE_LICENSE_COMPLIANCE.md](./docs/devspace/DEVSPACE_LICENSE_COMPLIANCE.md).
This repository does not claim that the complete product is closed-source or
legally cleared for distribution until the release checklist is completed.
