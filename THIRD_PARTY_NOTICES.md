# Third-Party Notices Inventory

This file is an engineering inventory. The authoritative engine notice set is
the generated `about:license` page shipped with the browser.

## Browser foundation

| Component | License | Notes |
| --- | --- | --- |
| Firefox / Gecko | MPL-2.0 plus component notices | Base engine release 162.0; see `about:license` and upstream source notices |
| Zen Browser desktop | MPL-2.0 | Source foundation at `github.com/zen-browser/desktop` |
| Zen source assets/icons | MPL-2.0 unless individually noted | Upstream headers retained |
| DEVSPACE original mark/branding | MPL-2.0 in this repository | Original vector source in `configs/branding-src/devspace/` |

## Build and development dependencies

`npm ci` installs development/build tooling only; these packages are not bundled
into the browser UI as JavaScript libraries. `package-lock.json` is the exact
resolution record. License counts from the audited tree:

| License family | Packages |
| --- | --- |
| MIT | 186 |
| ISC | 21 |
| Apache-2.0 | 14 |
| BSD-3-Clause | 2 |
| BSD-2-Clause | 1 |
| Python-2.0 | 1 |
| CC-BY-4.0 | 1 |
| MIT OR Apache-2.0 | 1 |
| MIT OR WTFPL | 1 |
| BSD-2-Clause OR MIT OR Apache-2.0 | 1 |

Notable direct tools:
- `@zen-browser/surfer` — MPL-2.0 build tool (includes an MPL-2.0 fork lineage)
- `typescript` — Apache-2.0
- `@babel/preset-typescript` and Babel transforms — MIT
- `globals`, `husky`, `lint-staged` — MIT
- `formal-git` — ISC
- `@zen-browser/prettier` — formatting tooling, MIT-family package
- `sharp` / `libvips` — Apache-2.0 and component licenses; build-time image
  dependency, overridden to a patched release
- `caniuse-lite` — CC-BY-4.0 data
- `@microsoft/eslint-plugin-sdl`, `eslint` ecosystem — MIT-family/Apache-2.0

The lockfile and each package's `LICENSE`/`package.json` are the source of truth.
Before release, generate a complete dependency license text bundle and attach it
to the installer or legal distribution page.

## Icons, fonts, media

- Zen/Firefox icon set: MPL-2.0, referenced from `chrome://browser/skin/zen-icons`.
- Firefox container icons: from `resource://usercontext-content/` under the
  Firefox asset licensing.
- DEVSPACE mark, private mark and wordmark: original SVG in
  `configs/branding-src/devspace/`.
- No new external fonts are bundled by DEVSPACE.
- `src/zen/welcome/welcome-background.mp4` is an upstream Zen media asset; its
  final distribution clearance/replacement is pending.

## Services and trademarks

DEVSPACE does not claim ownership of GitHub, Vercel, Supabase, or any third-party
service. Saved resource names/icons are user-created labels, and the product does
not bundle those companies' logos. Links only navigate to user-saved URLs.

Zen, Firefox and Mozilla are the property of their respective owners. They are
used descriptively to identify the open-source foundation. DEVSPACE is not an
official Zen or Mozilla product.

## Inventory limitations

- This inventory does not enumerate every transitive Gecko third-party source
  file; that is the role of the engine's generated license page and upstream
  source notices.
- A final commercial release should include the full license texts, a lockfile
  audit, an SBOM, and reviewed trademark usage.
