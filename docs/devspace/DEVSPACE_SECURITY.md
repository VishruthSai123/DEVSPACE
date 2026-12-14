# DEVSPACE Security Model and Verification Notes

## Scope

DEVSPACE adds privileged chrome code to a Firefox/Zen fork. It does not replace
the browser's security architecture. This document describes the added attack
surface, the controls in the new code, and what still requires release-time
testing.

## Preserved browser protections

The fork retains:
- Gecko multi-process content sandboxing
- certificate validation and NSS
- Safe Browsing integration when configured
- CSP and principal separation for remote content
- popup blocking and permission prompts
- Firefox download protection
- private browsing semantics
- extension isolation and the signed/system extension policy
- React/HTML content restrictions in chrome documents

DEVSPACE does not disable certificate checks, CSP, sandboxing, mixed-content
protections, or safe browsing.

## Privileged boundary

All project, identity, snapshot and tab code runs in a privileged browser chrome
window. Saved resource URLs are validated on write and again before opening. The
launch path creates a normal remote tab with:
- a system triggering principal (the chrome caller)
- an optional `userContextId` selected from a verified container
- no injected scripts, cookies, headers, or API credentials

Remote pages still execute under their normal content principal. No privileged
object is exposed to ordinary website JavaScript.

## URL handling

`validateResourceUrl()`:
- allows only HTTP(S)
- canonicalizes with the WHATWG URL parser
- rejects embedded username/password
- rejects common credential/token query keys
- rejects token-like fragments
- rejects local-file, JavaScript, data, blob, about, chrome and other schemes
- accepts scheme-less input only for explicitly local development hosts
- caps URL length at 4096 characters

`sanitizeSnapshotUrl()` additionally strips known sensitive query parameters and
the entire fragment before saving. Non-web tabs are not snapshotted.

The user can still save a URL containing a secret under an unrecognized parameter
name or in the page title. The UI warns against pasting tokens, and URL
validation covers the common cases. This is a data-minimization control, not a
general-purpose secret scanner.

## Metadata confidentiality

`devspace/state.json` is stored inside the Firefox profile. It is protected by
the operating-system profile permissions, but it is **not separately encrypted**.
It must not contain credentials or cookies. Tests enforce token stripping in
snapshots and URL validation rejects known credential-bearing URLs.

The dashboard's resource launch does not call GitHub, Vercel, Supabase, or any
third-party API. It only navigates to saved URLs. No OAuth token is requested or
stored.

## Container isolation truth

Firefox containers isolate cookies, site storage, caches and related data by
origin attributes. They do not isolate:
- extensions
- the browser process
- downloads
- bookmarks/history
- the whole profile
- all network state

DEVSPACE describes identities as containers, not as independent profiles. This
is repeated in the identity manager copy and data model. A deleted container
loses its site data; the UI warns, counts open tabs, closes them after
confirmation, and then calls the native remove flow.

## Tab unloading and data-loss controls

- Unloading uses `gBrowser.explicitUnloadTabs`, the native Gecko path.
- The currently selected tab cannot be unloaded from the DEVSPACE panel.
- The user confirms before unload and is warned that unsaved page state can be
  lost.
- Parking closes a tab; the UI explicitly warns about unsaved form state and
  keeps a sanitized restore URL.
- Parked is distinguished from unloaded throughout the UI and documentation.
- No automatic aggressive unloading is enabled.

## Redirect/loop warning

The per-window controller records top-level HTTP(S) locations per tab. Five
navigations to exactly the same URL within seven seconds trigger a non-blocking
warning with a Stop action. The detector:
- does not modify requests or responses
- does not block redirects
- does not treat differing OAuth redirect URLs as a loop
- can be dismissed
- is informational, not a security boundary

## Privileged code and input validation

User strings are inserted with `textContent` or form control values, not
concatenated into executable HTML. JSON persistence is parsed by `IOUtils`, not
`eval`. Resource URLs are passed to the browser's navigation API only after
validation. Store IDs and references are length-limited and checked. Container
IDs come from Firefox's service and are revalidated before use.

## Dependency audit

At the time of this build:

- `npm audit` reports **1 low** advisory (`@babel/core` arbitrary file read via a
  sourceMappingURL comment, a build-time dependency).
- Transitive `cross-spawn` was upgraded to the fixed 7.1.1 line. Surfer 1.14.9's
  Windows lookup call was adapted with a reproducible post-install patch.
- `follow-redirects`, `yaml` and `sharp` are overridden to patched releases.
- These are build/dev dependencies, not browser-runtime libraries.
- A full Gecko third-party audit is a release gate; see
  `DEVSPACE_LICENSE_COMPLIANCE.md`.
- No automated dependency audit result is a claim that the browser is secure.

## Product service endpoints

DEVSPACE disables automatic browser updates until the owner supplies a signed
DEVSPACE update host. The upstream Zen share service endpoint is set to empty in
`prefs/zen/share.yaml`; the share client is therefore not a data-upload channel
to Zen in this build. Branding/installer URLs point only to the DEVSPACE fork.
If a DEVSPACE-operated share or update service is introduced, it requires a new
privacy review, explicit user disclosure, and opt-in behavior where applicable.

## Release blockers

- A signed Windows Authenticode build and signed MAR update path are not present.
- The update service is intentionally disabled until a DEVSPACE-owned host exists.
- Private vulnerability response and a support contact must be assigned.
- Full browser tests, fuzzing, and upstream security patch throughput must be
  verified on the release branch.
- The final license/compliance review must be completed by the owner's counsel.

## Test evidence

Engine-independent checks that passed during development:

```text
npm run test:devspace   21/21 passed
npm run typecheck       passed
npm audit               1 low (build-time @babel/core)
npx prettier --check    passed for DEVSPACE new files after formatting
```

A local Windows verification build and the `zen/tests/devspace` browser
mochitest (104/104 passed, 106 checks) passed; see
`DEVSPACE_BUILD_VERIFICATION.md`.
The release LTO build, signed installer, update path, and full upstream test
suite remain release gates.
