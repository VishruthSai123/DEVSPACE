# DEVSPACE Release Compliance Checklist

Complete every item before publishing a commercial build. Marking an item
"done" requires evidence, not intent.

## Source and licensing

- [ ] Exact release source tagged and archived
- [ ] Source archive checksum published
- [ ] `LICENSE` (MPL-2.0) included
- [ ] `THIRD_PARTY_NOTICES.md` reviewed and bundled
- [ ] Generated `about:license` page present in binary
- [ ] All modified MPL files identified in release notes
- [ ] Corresponding source available under MPL-2.0
- [ ] No additional restrictions imposed on MPL-covered files
- [ ] Final commercial licensing model reviewed by counsel
- [ ] Trademark review completed for DEVSPACE name/logo
- [ ] Upstream Zen/Mozilla attribution present and non-misleading
- [ ] Third-party asset/font/icon licenses audited
- [ ] SBOM and dependency license-text bundle produced

## Security

- [ ] Authenticode certificate configured for Windows binaries
- [ ] MAR/update signing configured
- [ ] Private vulnerability-reporting channel active
- [ ] Safe browsing/certificate/sandbox/CSP configuration verified unchanged
- [ ] Resource URL validation tests passing
- [ ] Snapshot secret-stripping tests passing
- [ ] Container deletion warning and site-data semantics verified
- [ ] Redirect warning does not block OAuth
- [ ] Dependency audit reviewed; no unaccepted critical/high runtime risk
- [ ] Full Gecko security-update delta reviewed

## Build and test

- [ ] `npm ci` clean
- [ ] Typecheck passes
- [ ] Lint passes
- [ ] DEVSPACE unit tests pass
- [ ] Full build completes from a clean tree
- [ ] Browser launches
- [ ] Upstream browser smoke suite passes
- [ ] DEVSPACE mochitests pass
- [ ] Project create/rename/delete/switch/manual checks pass
- [ ] Two identities on the same site remain isolated
- [ ] Resource launch with correct identity verified
- [ ] Snapshot save/restore and restart recovery verified
- [ ] Duplicate tab detection and bulk actions verified
- [ ] Native unload/reload verified
- [ ] Downloads, bookmarks, history, extensions, private browsing verified
- [ ] Light and dark themes verified
- [ ] Browser upgrade preserves DEVSPACE metadata
- [ ] Corruption/backup recovery tested on a synthetic profile
- [ ] No new runtime console errors

## Packaging

- [ ] Windows installer builds
- [ ] Installer displays DEVSPACE identity and icons
- [ ] Uninstall removes application files and preserves user profile choice
- [ ] Signed installer verifies
- [ ] Update manifest points to a DEVSPACE-owned host
- [ ] Update check, download, install and rollback verified
- [ ] Source-offer link present in release page
- [ ] Release notes list base Firefox/Zen commit and known limitations

## Documentation

- [ ] Installation guide
- [ ] Upgrade/backup guide
- [ ] Security/privacy statement
- [ ] Container isolation limitation explained
- [ ] Unsaved-state/unload warning explained
- [ ] Support contact active
- [ ] Final brand/localization review complete

## Owner sign-off

- [ ] Product owner approves release
- [ ] Security owner approves release
- [ ] Legal/licensing owner approves release
