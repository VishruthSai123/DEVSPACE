# DEVSPACE Licensing and Open-Source Compliance

This is an engineering compliance record, not legal advice. A final review by
qualified counsel and the repository owner is required before a commercial
release.

## Upstream licenses

- Zen Browser desktop repository: Mozilla Public License 2.0 (MPL-2.0). The
  root `LICENSE` is the MPL-2.0 text and is preserved.
- Firefox/Gecko: MPL-2.0 and additional component notices. The generated
  `about:license` page is the authoritative in-product notice set for the engine.
- Zen source files retain their existing headers and copyright notices.
- Branding, fonts, icons and other assets must be audited independently. The
  upstream Zen branding assets are replaced in this fork with original DEVSPACE
  assets under `configs/branding-src/devspace/`.

## DEVSPACE additions

Every new DEVSPACE source file carries the MPL-2.0 header:

- `src/zen/devspace/DevSpaceStore.sys.mjs`
- `src/zen/devspace/DevSpaceUtils.sys.mjs`
- `src/zen/devspace/DevSpaceWindow.sys.mjs`
- `src/zen/devspace/devspace.css`
- `src/zen/devspace/assets/devspace-mark.svg`
- `src/zen/devspace/moz.build`
- `src/zen/devspace/jar.inc.mn`
- `scripts/devspace_branding.mjs`
- `scripts/devspace_branding_icons.py`
- `scripts/apply_devspace_brand.py`
- `scripts/patch-surfer.mjs`
- `tests/devspace/devspace_utils.test.mjs`
- `src/zen/tests/devspace/browser_devspace_store.js`
- `configs/branding-src/devspace/*.svg`

No new file is claimed to be proprietary merely because it is new. The current
implementation is MPL-2.0 throughout. If a future proprietary component is
introduced, it must be evaluated for MPL derivation and isolated only if that is
legally and technically appropriate. The complete product cannot truthfully be
described as closed-source while it contains MPL-covered code.

## Modified upstream files

The DEVSPACE modifications to MPL-covered upstream files are listed in
`DEVSPACE_FEATURE_SOURCE_MAP.md` and in Git history. The corresponding source is
this repository. For every binary distribution, the complete corresponding source
for the exact build tag must be archived and made available under MPL-2.0.

## Third-party components

- Firefox/Gecko's generated `about:license` page contains the Mozilla notice set
  for the engine. Do not remove it.
- The build/development npm dependencies are inventoried in
  `THIRD_PARTY_NOTICES.md`; the lockfile is `package-lock.json`.
- DEVSPACE icons reference the Zen/Firefox icon set under MPL-2.0, and standard
  container icons from Firefox's `resource://usercontext-content/`.
- The DEVSPACE mark is an original vector asset created for this project; no
  third-party logo is incorporated.
- No new web font is bundled. Existing Zen typography assets retain their
  upstream notices.
- The welcome background video remains the upstream Zen asset and is abstract;
  it must be replaced or cleared with the final brand asset review because it is
  an upstream asset even if it contains no visible wordmark.

## Source publication process

For each release candidate:

1. Commit all source changes; tag the exact release commit.
2. Publish the source archive for that tag (GitHub source archive plus a signed
   checksum).
3. Keep `LICENSE`, `THIRD_PARTY_NOTICES.md` and the MPL notice with the source.
4. Include the generated `about:license` content in the binary.
5. Record the upstream commit hash and the Firefox base version in the release
   notes and the build metadata.
6. Publish corresponding source for MPL-covered files under MPL-2.0; do not
   impose additional restrictions on those files.
7. Preserve notices in generated installers and legal panels.

Suggested source-offer artifact: GitHub release assets plus a permanent source
tag, with checksums and a `SOURCE_OFFER.md` link. A written offer can be used only
where the MPL permits and where the owner's counsel approves it.

## Trademark review

- DEVSPACE is presented as an independent product.
- Upstream is identified as Zen Browser/Firefox in attribution and `about`
  surfaces.
- Zen logos, wordmarks, update endpoints and donation endpoints are not presented
  as DEVSPACE branding.
- Internal code identifiers containing "Zen" are retained for upstream
  maintainability and are not user-facing product branding.
- Visible localization strings were rebranded with
  `scripts/apply_devspace_brand.py`; a native-language quality pass is still
  required.
- Any future DEVSPACE name/logo trademark filing, domain ownership, support
  address and privacy policy are owner responsibilities.

## Release compliance checklist

See `RELEASE_COMPLIANCE_CHECKLIST.md`. No commercial release should be published
until the owner has:
- confirmed the final licensing model with counsel
- verified all source and third-party notices in the installer
- established a source-publication URL for each binary
- signed the Windows installer and update artifacts
- configured a private security-response channel
- reviewed the rebranding for trademark and localization quality
