# DEVSPACE Acceptance Test Matrix

Use this matrix for the first built Windows candidate and repeat it after an
upstream sync. A checked item requires an observed result in this environment,
not a design review.

| # | Scenario | Method | Status |
| --- | --- | --- | --- |
| 1 | Create project | Dashboard → New project; verify workspace and metadata | Passed (built browser; workspace + metadata) |
| 2 | Rename project | Edit project; verify dashboard, sidebar and Zen workspace label | Not yet tested |
| 3 | Delete project safely | Delete; verify tabs close only for linked workspace and cookies/history remain | Not yet tested |
| 4 | Create two identities | Identity manager → New identity ×2 | Partial (one container identity created) |
| 5 | Two logins same site | Log in with each container; verify separate avatar/session | Not yet tested |
| 6 | Identity switch no crossover | Open saved resource with identity A, then B | Not yet tested |
| 7 | Project default identity | Set project default; open new resource; verify badge/container | Not yet tested |
| 8 | Resource in correct identity | Create resource with identity; launch | Not yet tested |
| 9 | Multiple resources | Add source/deploy/database/local/docs/API/AI categories | Not yet tested |
| 10 | Reorder and pin | Drag cards, move up/down, pin/unpin, reopen dashboard | Implemented; manual acceptance pending |
| 11 | Switch project | Use dashboard, sidebar panel, and command palette | Partial (dashboard/controller switch passed; sidebar/command palette UI pending) |
| 12 | Restore previous project | Restart browser; verify last project/workspace | Not yet tested |
| 13 | Close/reopen browser | Verify profile metadata survives | Passed (state + backup survived restart) |
| 14 | Restore tabs/project metadata | Verify native session and DEVSPACE snapshot both load | Not yet tested |
| 15 | Duplicate detection | Open same URL in two tabs; tab manager reports group | Not yet tested |
| 16 | Park/restore tab | Park → close → restore URL/identity; test Restore all | Implemented; manual acceptance pending |
| 17 | Unload/recover tab | Unload inactive tab; confirm pending state; select to reload | Implemented; native pending state verified in engine |
| 18 | Localhost | Save `localhost:<port>` resource; launch | Passed (opens separate tab and dismisses dashboard; unreachable port does not re-show dashboard) |
| 19 | OAuth redirect | Run a legitimate OAuth flow; verify no DEVSPACE block | Native path preserved; manual acceptance pending |
| 20 | Extensions | Open, enable, and use an extension | Native path preserved; compatibility report active |
| 21 | Downloads | Download a file; verify normal handling | Native path preserved; compatibility report active |
| 22 | Bookmarks/history | Add bookmark and visit history | Not yet tested |
| 23 | Private browsing | Open private window; verify DEVSPACE panel absent and no metadata writes | Implemented by design; manual acceptance pending |
| 24 | Light/dark themes | Switch appearance; inspect dashboard, dialogs, panel | Partial (dark dashboard inspected) |
| 25 | Upgrade safety | Build/upgrade with existing state; verify schema/backup | Migration implemented; manual upgrade test pending |
| 26 | Export/import | Export JSON, change data, import, verify backup and remap | Store round-trip passed; file-picker manual test pending |
| 27 | Corrupt/backup recovery | Corrupt primary, restart, verify backup load and report | Implemented; manual corruption test pending |
| 28 | Crash recovery | Force-close with project tabs, restart, verify crash count/recovery snapshot | Crash detection verified; snapshot test pending |
| 29 | Compatibility report | Open Settings > Compatibility; verify container/window/native rows | Passed in built browser |
| 30 | Resource drag ordering | Drag a resource above/below another; verify persistence | Passed with synthetic drag events |
| 31 | External resource Open/Recent | Open Vercel and Supabase from dashboard; verify immediate dashboard dismissal and site load | Passed in built browser (`https://vercel.com/`, `https://supabase.com/`) |
| 32 | Unlinked project recovery | Switch to a project with `workspaceId: null`; verify workspace creation and resource open | Passed in built browser and browser mochitest |
| 33 | AI provider setup and limits | Open AI settings; verify provider readiness/setup commands, edit limits, restore defaults, add/remove custom ACP | Passed in browser mochitest and Node harness tests |
| 34 | External workspace deletion | Delete a Zen workspace natively; verify project disappears from active Home and is archived with data | Passed in browser mochitest with real workspace APIs |
| 35 | Archive recovery | Open Archived projects; restore, relink, clear data, and delete workspace actions | Passed in browser mochitest (restore/relink/clear paths exercised) |
| 36 | Transactional create | Simulate metadata write failure during project creation; verify workspace rollback and no orphan metadata | Passed in browser mochitest |
| 37 | New-tab Home preference | Turn off `showHomeOnNewTab`; verify native new tab remains and explicit launcher still opens Home | Passed in browser mochitest |
| 38 | Pane corners and gutter | Open AI docked; verify viewport, Home, and AI host all use 20 px on all four corners and an 8 px+ gutter | Passed in browser mochitest and built-app geometry audit |
| 39 | Splitter geometry | Verify splitter spans exactly the gutter, hit width equals gap, full pane height; keyboard width restore | Passed in browser mochitest |
| 40 | Overlay layout | Resize window below docked threshold; verify stable parent, overlay 8 px insets, hidden splitter, equal corners | Passed in browser mochitest and built-app audit |
| 41 | Sidebar/tab isolation | Toggle and resize AI/Home; verify Zen sidebar expanded state and empty-tab guard are unchanged | Passed in browser mochitest |
| 42 | Voice mode switch and HUD | Switch Agent to Voice and back; verify mode button, local speech route, HUD orb in `#zen-tabbox-wrapper`, settings save, and sidebar/tab state unchanged | Passed in browser mochitest |
| 43 | Voice settings validation | Save loopback endpoint, language, input mode, consent, and HUD position; verify version 3 persistence and rejection of unsafe/non-loopback values | Passed in browser and Node tests |
| 44 | Voice consent and microphone lifecycle | Press HUD mic without consent; verify Settings opens and capture stays off. With fake microphone, verify 20 ms 16 kHz PCM blocks, level updates, and release on stop | Passed in browser mochitest |
| 45 | Final-only turn and barge-in | Feed partials/early speech; verify no dispatch. Release push-to-talk to dispatch once; in hands-free start new speech while working and verify `/stop` interrupt without partial dispatch | Passed in browser mochitest |
| 46 | Local speech service | Test `/voice/transcribe` missing config (503), invalid audio, loopback Whisper `/inference`, OpenAI-compatible endpoint, and non-loopback rejection | Passed in Node tests |
| 47 | Voice fast path and policy parity | Call `/voice/turn` with `scroll down`; verify `browser_scroll` through normal policy/audit with zero model turns/screenshots; deny origin and verify blocked | Passed in Node harness test |

## Static/unit checks already executed

```text
npm run test:devspace                 38/38 passed (includes voice suite)
npm run typecheck                     passed
npm run tokens -- --check             passed
mach configure                        passed (Windows SDK 10.0.26100)
mach build -j4                        passed (local non-LTO verification build)
mach mochitest --headless zen/tests/devspace
                                      274 passed, 0 failed, 6 todo
mach lint -l eslint -l stylelint zen/devspace zen/tests/devspace
                                      0 errors, 0 warnings
```

## Data/security checks already executed

- Unsafe `javascript:`, `data:`, `file:`, `about:`, `blob:` resource URLs rejected.
- URL credentials and common access-token query keys rejected.
- Snapshot URLs strip sensitive parameters/fragments.
- Invalid persisted resources are dropped while valid projects remain.
- Duplicate workspace mapping and dangling identity refs repaired.
- Project and resource deletion semantics documented.
- Container deletion warning/count path exercises native container APIs.
- Canvas coordinate click/hover/drag generated trusted pointer and click events
  on a live canvas; the agent overlay rendered above page content.
- Viewport and full-page screenshots redacted all three detected sensitive fields.
- Native upload picker opened for a file input and cancellation returned
  `canceled: true` without reading a file.
- Site policies normalize origin allow/deny and session/persistent scope and
  report screenshot/upload/coordinate policy capabilities.
- Resource Open creates and selects a new tab and hides the dashboard
  synchronously even while the tab is still on `about:blank`.
- Unlinked projects are repaired with a new linked workspace on switch, and
  their resources open in that workspace.
- Dashboard hover state keeps the Open button ink dark on the card surface with
  a distinct border (computed style + screenshot checked).

## Outstanding test blockers

- Local build and zen/tests/devspace mochitest pass; remaining manual scenarios
  above and the full upstream Gecko suite are still release gates.
- Signed installer, Authenticode, MAR/update tests require owner credentials,
  signing, and a DEVSPACE update host.
- Release packaging must use the normal LTO configuration; the local verification
  build used a non-LTO generated spec.
