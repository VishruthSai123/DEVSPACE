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
| 10 | Reorder and pin | Move up/down, pin/unpin, reopen dashboard | Not yet tested |
| 11 | Switch project | Use dashboard, sidebar panel, and command palette | Partial (dashboard/controller switch passed; sidebar/command palette UI pending) |
| 12 | Restore previous project | Restart browser; verify last project/workspace | Not yet tested |
| 13 | Close/reopen browser | Verify profile metadata survives | Passed (state + backup survived restart) |
| 14 | Restore tabs/project metadata | Verify native session and DEVSPACE snapshot both load | Not yet tested |
| 15 | Duplicate detection | Open same URL in two tabs; tab manager reports group | Not yet tested |
| 16 | Park/restore tab | Park → close → restore URL/identity | Not yet tested |
| 17 | Unload/recover tab | Unload inactive tab; confirm pending state; select to reload | Not yet tested |
| 18 | Localhost | Save `localhost:<port>` resource; launch | Not yet tested |
| 19 | OAuth redirect | Run a legitimate OAuth flow; verify no DEVSPACE block | Not yet tested |
| 20 | Extensions | Open, enable, and use an extension | Not yet tested |
| 21 | Downloads | Download a file; verify normal handling | Not yet tested |
| 22 | Bookmarks/history | Add bookmark and visit history | Not yet tested |
| 23 | Private browsing | Open private window; verify DEVSPACE panel absent and no metadata writes | Not yet tested |
| 24 | Light/dark themes | Switch appearance; inspect dashboard, dialogs, panel | Partial (dark dashboard inspected) |
| 25 | Upgrade safety | Build/upgrade with existing state; verify schema/backup | Not yet tested |

## Static/unit checks already executed

```text
npm run test:devspace                 10/10 passed
npm run typecheck                     passed
npm run tokens -- --check             passed
mach configure                        passed (Windows SDK 10.0.26100)
mach build -j4                        passed (local non-LTO verification build)
mach mochitest --headless zen/tests/devspace
                                      17/17 subtests, 0 failures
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

## Outstanding test blockers

- Local build and zen/tests/devspace mochitest pass; remaining manual scenarios
  above and the full upstream Gecko suite are still release gates.
- Signed installer, Authenticode, MAR/update tests require owner credentials,
  signing, and a DEVSPACE update host.
- Release packaging must use the normal LTO configuration; the local verification
  build used a non-LTO generated spec.
