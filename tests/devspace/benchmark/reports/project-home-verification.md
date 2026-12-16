# DEVSPACE Project Home and lifecycle verification

Captured 2026-12-16 on the local Windows preview profile/build.

## Automated

```text
npm run typecheck                         passed
npm run tokens -- --check                 passed
npm run test:devspace                     31/31 passed
mach lint -l eslint -l stylelint zen/devspace zen/tests/devspace
                                          0 errors, 0 warnings
mach mochitest --headless zen/tests/devspace
                                          205 passed, 0 failed, 5 todo
                                          (210 subtests, 211 checks)
```

New browser coverage:

- Project Home mounts without the duplicate `.devspace-sidebar` rail,
  `#devspace-project-panel`, `.devspace-tool-grid`, or command-center card.
- `Project home` context, search field, Workspace pulse, latest snapshot strip,
  AI activity card, and recovery entry exist.
- External native workspace deletion via `gZenWorkspaces.removeWorkspace()`
  archives the adopted project (`archivedAt` set, `workspaceId = null`), keeps
  its resource, removes it from `getActiveProjects()`, and never renders the
  deleted project as the active Home project.
- Archived project recovery dialog lists the project; `restoreArchivedProject()`
  creates and verifies a new workspace, links the project, preserves resources,
  and opens the resource from Home.
- Project creation with a simulated metadata failure reports the real error,
  rolls back the created workspace, and leaves no orphan workspace or metadata.
- `showHomeOnNewTab = false` keeps native `about:blank` tabs free of Project Home
  while the explicit launcher still opens a marked Home tab.

New Node coverage:

- `showHomeOnNewTab` defaults true and can be disabled.
- `archivedAt` normalization keeps archived metadata and never lets an archived
  project become `activeProjectId`.
- Duplicate workspace mappings archive the duplicate rather than leaving a ghost.

## Built-app smoke

The running `dist/bin/devspace.exe` preview profile reported:

```json
{
  "dashboardVisible": true,
  "hasSidebarRail": false,
  "hasProjectPanel": false,
  "hasToolGrid": false,
  "breadcrumb": "Project home",
  "hasWorkspacePulse": true,
  "hasLatestSnapshot": true,
  "aiSummary": "Open AI to run tasks for this project.",
  "preferences": [
    "Reopen the last active project",
    "Create periodic session snapshots",
    "Confirm before unloading a tab",
    "Recover after an unclean shutdown",
    "Show DEVSPACE Home on new and blank tabs"
  ]
}
```

## Behavior summary

| Event | Result |
| --- | --- |
| Zen workspace deleted externally, project has data | Archived immediately; hidden from active Home; recoverable |
| Zen workspace deleted externally, project is empty | Purged |
| Archived project restored | New workspace created and verified; project linked; resources/snapshots kept |
| Archived project relinked | Links to an unclaimed workspace after uniqueness check |
| Project metadata write fails during create | New workspace rolled back; dialog shows real error |
| Workspace removal fails during delete | Project metadata kept; explicit error toast |
| Clear project data | Resources/snapshots/description cleared; workspace and tabs kept |
| `showHomeOnNewTab` off | Native new/blank tabs remain native; launcher creates a marked Home tab |
