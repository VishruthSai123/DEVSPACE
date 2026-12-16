# DEVSPACE Architecture

## Design constraints

DEVSPACE is a product layer over a real browser. It deliberately reuses:

- Firefox's multi-process Gecko engine and sandbox
- Firefox SessionStore and Zen's session manager
- Zen workspaces as the native project/workspace engine
- Firefox containers through `ContextualIdentityService`
- `gBrowser` for tabs, pinning, switching, and native unloading
- Zen's URL-bar command palette
- Surfer/mach build, packaging, and update architecture

It does not add a second browser engine, an Electron shell, a Website WebView,
or a parallel tab database.

## Component diagram

```text
about:newtab / blank tab
        |
        v
browser.xhtml chrome window (one per window)
  - gZenWorkspaces ............... native workspaces
  - gDevSpace (DevSpaceWindow) ... per-window controller
       |-- DevSpaceStore ......... shared profile metadata (one per process)
       |-- dashboard overlay ..... new-tab surface
       |-- project panel ......... sidebar project switcher
       |-- tab manager ........... gBrowser tab operations
       |-- dialogs ............... projects/resources/identities/snapshots
       |-- redirect detector ..... navigation progress listener
       |
       +--> gBrowser / SessionStore / ContextualIdentityService

ZenUBActionsProvider (existing URL-bar command palette)
       |-- ZenUBGlobalActions .... static DEVSPACE actions
       +-- DevSpaceStore ......... dynamic resource results
```

## Browser-process boundaries

`DevSpaceStore.sys.mjs` is an ES module in the privileged browser process. It
owns the profile metadata file and is shared by every chrome window in the
parent process. `DevSpaceWindow.sys.mjs` is loaded into each normal chrome window
with `ChromeUtils.importESModule(..., { global: "current" })` and receives the
window through `window`.

No web content receives privileged access. Project resources are validated URLs;
launching one asks the privileged browser window to create a normal tab with the
chosen container. The remote document still runs under its normal content
principal and browser sandbox.

## Project/workspace mapping

```text
Project.id             DEVSPACE UUID (stable metadata identity)
Project.workspaceId    Zen workspace UUID (stable native identity)
Workspace.containerTabId -> identity.containerId -> ContextualIdentity userContextId
```

Rules:
- One active project may reference at most one workspace; archived projects
  keep their resources and snapshots with `workspaceId = null`.
- A workspace is adopted into a project automatically by the serialized
  reconciliation pass, using both `ZenWorkspaceDataChanged` and the post-cache
  `ZenWorkspacesUIUpdate` event.
- Workspace names/icons are synchronized into project metadata because both are
  presentation fields. Project descriptions/colors never enter the Zen session.
- When a workspace disappears:
  - an empty project (no resources, snapshots, parked tabs, recent entries, or
    description) is purged;
  - a project with user data is archived immediately with `archivedAt` and
    removed from active surfaces. It can be restored into a new workspace,
    relinked to an unclaimed workspace, or deleted permanently from
    Archived projects;
  - browser data is never deleted to make the model look tidy.
- Creation and deletion are serialized through one workspace mutation chain,
  and every create verifies the workspace before committing project metadata.
  Failed metadata writes roll back the workspace.
- The active project is derived only from the live active workspace. There is no
  fallback to a stale `activeProjectId` when the workspace was removed.
- Project deletion asks for confirmation, can remove the linked workspace and
  its tabs, and never clears cookies, history, bookmarks, downloads, or
  identities. Clearing project data keeps the workspace and its tabs.

## Project Home

Firefox and Zen still create real `about:newtab`/blank tabs. DEVSPACE listens for
tab selection and location changes. When the selected tab is a blank/new-tab
surface and `showHomeOnNewTab` is enabled (default), or when the tab is an
explicitly opened DEVSPACE Home tab, it displays an absolutely positioned
overlay in `#tabbrowser-tabbox`. The overlay:

- covers only the content area, not the URL bar, navigation controls, or sidebar
- is hidden immediately when the tab navigates to a web document
- uses only local store data and native browser APIs
- never replaces `gBrowser`, the URL bar, or the tab strip
- does not duplicate Zen's workspace sidebar, workspace switcher, or workspace
  creation UI; it is one project-focused page for the active workspace
- shows the project header, resources, recent opens, workspace pulse (tabs,
  identity, snapshots, latest-snapshot restore), and project AI activity

New-tab pages still load normally underneath. DEVSPACE's data view works offline;
no cloud account or external request is required for metadata rendering.

## Command palette reuse

Zen's existing URL-bar command palette is the command surface. DEVSPACE adds:

1. Static actions in `ZenUBGlobalActions.sys.mjs` for dashboard, projects,
   identities, snapshots, tabs, and preferences.
2. Dynamic actions in `ZenUBActionsProvider` for every saved project resource.
   The display label is the resource, the secondary label is the project, and
   matching also considers project name, category and URL.

The palette's `onEngagement` path calls `gDevSpace.openResource(...)`, which
switches to the correct project workspace and opens the tab in the selected
container. There is no hardcoded resource list.

## Sidebar launcher

`DevSpaceWindow` inserts a compact DEVSPACE button into Zen's existing sidebar
footer. Clicking it opens Project Home; it is a launcher only. The duplicate
project-list popover was removed so Zen's workspace sidebar remains the single
workspace switcher. Existing Zen workspace icons and keyboard behavior remain
untouched.

## Data persistence

`DevSpaceStore` writes an atomic JSON file to:

```text
<profile>/devspace/state.json
<profile>/devspace/state.backup.json
<profile>/devspace/state.corrupt-<timestamp>.json   (only after corruption)
```

The store:
- validates every persisted record
- drops unsafe/invalid resource URLs
- repairs dangling project/identity references
- preserves a last-good backup
- uses an atomic temp file and replacement
- debounces writes
- notifies chrome windows with `devspace-state-changed`

The profile remains the source of truth for browser content. DEVSPACE metadata is
small enough that a separate database dependency is unnecessary.

## Snapshots

Snapshots are separate from Firefox's native session file. A snapshot contains:
- project/workspace IDs
- sanitized URLs
- tab titles and order
- pinned state
- container ID
- active tab index
- timestamps

Before persistence, DEVSPACE removes known authentication query parameters,
drops URL fragments, rejects credentials, and skips non-HTTP(S) pages. It never
stores cookies, form values, passwords, localStorage, IndexedDB, or browser
session internals.

Restoring:
1. Confirms that current project tabs will be closed.
2. Switches to the project's native workspace.
3. Closes current project web tabs.
4. Opens snapshot URLs with validated container IDs (falling back to default if
   a container was deleted).
5. Restores pinned state and selected tab.

Firefox's native session restore remains responsible for ordinary browser
restart/crash recovery.

## Tab and memory operations

- Tab pin/unpin/close uses `gBrowser`.
- Unloading uses `gBrowser.explicitUnloadTabs`, the same native path already
  used by Zen's workspace unload action.
- Parking closes a tab and records a sanitized restorable URL. The UI explicitly
  says it closes the tab and can lose unsaved state.
- Shared content-process memory is sampled with
  `ChromeUtils.requestPerformanceMetrics()` when the build exposes it. Values
  are labelled as sampled content-process memory. The product does not display
  fabricated per-tab memory.
- No automatic aggressive unloading is enabled.

## Navigation safety

A `TabsProgressListener` observes top-level HTTP(S) locations per tab. Five
navigations to the same URL in seven seconds produce a non-blocking warning with
a Stop action. OAuth redirect chains use different URLs and are not classified as
loops. The detector does not modify requests, certificates, CSP, or safe-browsing
decisions.

## Error handling and failure isolation

- Store corruption falls back to the last good backup; the bad file is preserved.
- Invalid records are dropped individually rather than discarding the entire file.
- UI actions catch failures and show modal-bound errors or toasts.
- A failed workspace or container creation does not silently claim success.
- The controller is not initialized in private, little-window, or unsynced windows.
- The controller removes observers/listeners on window unload.

## Known architectural limits

- Exact per-tab memory is not consistently exposed by Gecko; it is not shown.
- Firefox containers isolate site data, not extensions, downloads, or the process
  as a whole. They are not profiles.
- Project relinking after a workspace is deleted outside DEVSPACE is exposed via
  the project actions menu; metadata is retained rather than destroyed.
- Automatic updates are disabled until a signed DEVSPACE endpoint exists.
- Full browser acceptance testing requires a completed Gecko build.
