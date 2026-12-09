# DEVSPACE Acceptance Test Matrix

Use this matrix for the first built Windows candidate and repeat it after an
upstream sync. A checked item requires an observed result in this environment,
not a design review.

| # | Scenario | Method | Status |
| --- | --- | --- | --- |
| 1 | Create project | Dashboard → New project; verify workspace and metadata | Pending build |
| 2 | Rename project | Edit project; verify dashboard, sidebar and Zen workspace label | Pending build |
| 3 | Delete project safely | Delete; verify tabs close only for linked workspace and cookies/history remain | Pending build |
| 4 | Create two identities | Identity manager → New identity ×2 | Pending build |
| 5 | Two logins same site | Log in with each container; verify separate avatar/session | Pending build |
| 6 | Identity switch no crossover | Open saved resource with identity A, then B | Pending build |
| 7 | Project default identity | Set project default; open new resource; verify badge/container | Pending build |
| 8 | Resource in correct identity | Create resource with identity; launch | Pending build |
| 9 | Multiple resources | Add source/deploy/database/local/docs/API/AI categories | Pending build |
| 10 | Reorder and pin | Move up/down, pin/unpin, reopen dashboard | Pending build |
| 11 | Switch project | Use dashboard, sidebar panel, and command palette | Pending build |
| 12 | Restore previous project | Restart browser; verify last project/workspace | Pending build |
| 13 | Close/reopen browser | Verify profile metadata survives | Pending build |
| 14 | Restore tabs/project metadata | Verify native session and DEVSPACE snapshot both load | Pending build |
| 15 | Duplicate detection | Open same URL in two tabs; tab manager reports group | Pending build |
| 16 | Park/restore tab | Park → close → restore URL/identity | Pending build |
| 17 | Unload/recover tab | Unload inactive tab; confirm pending state; select to reload | Pending build |
| 18 | Localhost | Save `localhost:<port>` resource; launch | Pending build |
| 19 | OAuth redirect | Run a legitimate OAuth flow; verify no DEVSPACE block | Pending build |
| 20 | Extensions | Open, enable, and use an extension | Pending build |
| 21 | Downloads | Download a file; verify normal handling | Pending build |
| 22 | Bookmarks/history | Add bookmark and visit history | Pending build |
| 23 | Private browsing | Open private window; verify DEVSPACE panel absent and no metadata writes | Pending build |
| 24 | Light/dark themes | Switch appearance; inspect dashboard, dialogs, panel | Pending build |
| 25 | Upgrade safety | Build/upgrade with existing state; verify schema/backup | Pending build |

## Static/unit checks already executed

```text
npm run test:devspace
npm run typecheck
npm run tokens -- --check
mach configure
targeted mach lint zen/devspace  (0 code errors; clang-format unavailable)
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

- Browser candidate build still in progress at the time this matrix was written.
- Installer signing/update tests require owner credentials and host.
- Multi-hour full Gecko test matrix is not practical in this single audit session;
  it remains a release gate.
