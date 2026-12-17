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

## AI browser-agent controls

The AI sidebar adds a privileged action broker around a local provider process:

- Browser actions resolve the live page origin at action time. Approvals show
  that origin plus the target URL and element. Missing live context falls back to
  an approval rather than trusting the task's starting URL.
- Site policies are per-origin and support `Allow`/`Deny` with
  `This session`/`Always` scope. `Deny` blocks page tools, downloads, tab
  targets, and saved-resource opens, and records `blocked_by_policy`; `Allow`
  only auto-approves non-sensitive actions.
  Sensitive actions (uploads, downloads, tab changes, resource opens, snapshots,
  sensitive-field typing) always ask, and sensitive approval cards do not offer
  memory shortcuts.
- Coordinate click/hover/drag actions synthesize pointer input only in the task
  tab. A closed shadow-root overlay with `pointer-events: none` shows the agent
  cursor and target; it is removed on stop, takeover, or completion. The tool
  surface still has no arbitrary JavaScript evaluation.
- `Take over` stops the harness task, rejects pending approvals, removes the
  overlay, and focuses page content. It does not leave the agent attached to a
  different tab.
- Uploads do not accept an agent-selected file path as the source of truth.
  After approval, `nsIFilePicker` opens; the chosen regular file is read once,
  capped at 5 MB, and injected into the file input. Cancellation reads nothing.
  Audit records the ref and an optional filename hint, never the selected path or
  file bytes.
- Screenshots query sensitive field rectangles immediately before capture and
  paint opaque masks into the returned bitmap for viewport, full-page, and
  element screenshots. The capture fails if the sensitive-field query fails.
  Redaction happens before any response is cached or returned. This is
  field-level redaction: secrets painted into canvas/image/PDF/video or embedded
  in cross-origin frames are not detected.
- Viewport screenshot caching is per task (cleared on task reset), keyed by URL,
  viewport, scroll position, and visual mutation serial, and refuses to cache
  pages containing `canvas`, `video`, `iframe`, `object`, or `embed`. Cached
  responses still carry redaction metadata.
- `browser_wait_for` is a read-only, bounded (≤15s) poll over visible text,
  validated CSS selectors, URL substrings, or snapshot refs with `present` /
  `absent` state. It evaluates no page JavaScript and still passes site policy.
- Per-task traces in `traces.ndjson` are local diagnostics with 5 MB rotation and
  are cleared with task history. Spans contain timing, byte/token estimates,
  tool names, decisions, URLs, and bounded error strings; they do not record tool
  arguments, typed text, passwords, uploaded bytes, prompts, or model output.
- Provider startup uses the reasoning level chosen in **AI settings**, with
  explicit environment overrides (`DEVSPACE_CLAUDE_EFFORT`,
  `DEVSPACE_CODEX_EFFORT`, default `medium`) rather than inheriting accidental
  high defaults; local Ollama requests use an explicit temperature. Only levels
  advertised by Claude/Codex are accepted; ACP applies a level only when the
  session exposes a reasoning config option.
- The task tab follows top-level navigation and explicit tab/resource opens.
  Tab discovery and switching are scoped by identity container and workspace.
  A closed task tab fails the next action.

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

## Batch, handoff, Flows, and memory controls

- `browser_act` evaluates policy per step. New origins and sensitive fields pause
  at that step; a batch approval cannot skip a sensitive gate. Side-effectful
  selector self-heal requires approval.
- Sensitive fills become a human handoff. The provider receives only a filled
  flag; secrets are excluded from model-visible context, snapshots, screenshots,
  audit, traces, receipts, and checkpoint step values.
- Flows are versioned local JSON with allowed origins, risk classes, assertions,
  secret slots, and idempotency. Export/import removes secret values. A failed or
  unverified Flow is never reported as successful; the runner exits with an error
  receipt.
- Local memory is profile-local and strictly project/identity scoped; search
  results cite URL/title/timestamp; export and delete are explicit. Automated
  tests verify that one project's memory cannot be returned by another project.
- Parallel reads are read-only, limited by the user's `parallelReadUrls`
  (default 4, hard max 8) and `parallelReadConcurrency` (default 3, hard max 4),
  use the task tab's container/workspace, and deny site policies before loading.
  They never write, approve, or execute Flows.
- Inbound MCP tools expose read-only projects/resources/tabs/snapshots, parallel
  reads, Flow listing, and memory search. Existing browser action tools still run
  through the same harness policy and approval broker; write-Flow execution stays
  panel/approval-driven.
- Checkpoint files and receipts are sanitized local artifacts; the resume UI is a
  review-first draft rather than an automatic duplicate retry.

## AI provider settings and task limits

- `settings.json` is local, versioned, atomically written, and re-validated by
  the harness. Unknown providers, paths with control characters, malformed
  custom commands, and out-of-range limits are dropped or clamped.
- Provider install/sign-in commands are displayed text with Copy buttons; the
  browser never executes them. Auth stays in the provider CLI, and DEVSPACE does
  not store API keys for built-in engines.
- Custom ACP commands are split into an executable plus argument array and
  launched without shell interpolation. They receive only their allowlisted
  environment; foreign provider API keys are stripped from child environments.
- The local Ollama URL and provider binary paths are explicit user overrides.
  Invalid overrides fail closed with a visible provider error and do not silently
  fall back to a different executable.
- Task limits are snapshot at task start and enforced by the harness. A
  hand-edited settings file cannot exceed the hard ceilings: 500 tool calls,
  180 minutes, 200 model turns, 100 batch steps, 8 parallel URLs, or 4 workers.
- Disabling a provider removes it from task selection without deleting account
  data or its saved preferences.
- Project Home performs no network requests and uses only local store/state APIs.
  Project AI activity read-only reads local harness receipts/Flows; it never
  starts the harness or sends page content anywhere.
- Workspace reconciliation treats Zen as authoritative for workspace existence:
  external deletion purges empty metadata or archives data-bearing metadata,
  hides it from active UI, and preserves resources/snapshots until explicit
  Restore, Relink, or permanent Delete. No browser cookies, history, bookmarks,
  or containers are deleted by archive/restore.
- Create/delete operations are serialized; failed project metadata creation
  rolls back the newly created workspace, and failed workspace deletion leaves
  project metadata intact.
- Clearing project data and deleting a workspace are separate confirmations, so
  a metadata cleanup cannot accidentally close the user's workspace tabs.
- `showHomeOnNewTab` is a local preference; disabling it restores native new-tab
  behavior without changing stored project data.

## Voice browser-agent controls

- Voice mode reuses the same harness task, per-step tool policy, site
  allow/deny, approvals, sensitive-field handoff, limits, audit, receipts, and
  task-tab scoping as typed tasks. It adds no unrestricted action path.
- Speech is local-only through a loopback transcription endpoint. The harness
  accepts only a bounded, validated mono 16-bit PCM WAV over
  `POST /voice/transcribe`, rejects missing configuration (`503`) and invalid
  audio (`400`), and never falls back to a cloud STT service. Audio and
  transcripts are not written to logs or disk by the speech path.
- The fast `browser_scroll` route is limited to exact final-transcript scroll
  phrases. It calls the same tool/policy/audit/receipt path, records
  `source: voice_local`, has no model turn or screenshot, and still respects
  denied origins. `stop`/`cancel` only stop local session work.
- Only final transcripts dispatch. Partials/early requests are aborted on
  resumed speech or generation changes. In hands-free mode speech onset stops
  the active task, drops stale callbacks, and returns to listening; Stop,
  Take over, approval, handoff, blur, mode switch, and unload release capture.
  `DevSpaceVoiceRegistry` permits one active microphone window.
- The HUD is a stable root-level child of `#zen-tabbox-wrapper`; it does not
  reparent DOM, shift page layout, or mutate Zen sidebar/tab attributes.
  Position drag is clamped inside the wrapper and persisted as validated 0–1
  coordinates.
- Capture uses Gecko's privileged `getUserMedia` only after explicit Voice
  settings consent, with a persistent always-visible HUD recording indicator
  because system-principal `getUserMedia` bypasses the normal content permission
  prompt. No microphone starts in Agent mode, on browser launch, or in the
  background. Approvals cannot be granted by ordinary voice input.
- Cloud realtime transports are disabled in this build. Settings v3 validates
  and reserves their fields, `/health` reports realtime unavailable, and no API
  key is requested, stored, or forwarded to a provider.

## Test evidence

Engine-independent checks that passed during development:

```text
npm run test:devspace   38/38 passed
npm run typecheck       passed
npm run tokens -- --check passed
npm audit               1 low (build-time @babel/core)
npx prettier --check    passed for DEVSPACE new files after formatting
```

A local Windows verification build and the `zen/tests/devspace` browser
mochitest (274 passed, 0 failed, 6 todo) passed; see
`DEVSPACE_BUILD_VERIFICATION.md` and `DEVSPACE_VOICE.md`. Coordinate canvas input, the takeover overlay,
site-policy controls, native-picker open/cancel, sensitive screenshot
redaction, screenshot caching/redaction metadata, and Phase 1 benchmark/live
traces were also exercised in the running browser; evidence is recorded in
`DEVSPACE_AI.md`.
The release LTO build, signed installer, update path, and full upstream test
suite remain release gates.
