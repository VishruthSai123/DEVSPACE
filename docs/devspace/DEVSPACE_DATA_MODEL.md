# DEVSPACE Data Model

Schema version: **2**

Storage: `<profile>/devspace/state.json`, UTF-8 JSON, atomic temp-file write,
last-good backup at `state.backup.json`.

The schema is deliberately small and free of browser-owned data. Firefox owns
cookies, history, bookmarks, passwords, downloads, open tabs and session state.
Zen owns workspaces and workspace tabs.

## Root object

```json
{
  "schemaVersion": 2,
  "projects": [],
  "identities": [],
  "resources": [],
  "snapshots": [],
  "parkedTabs": [],
  "recentResources": [],
  "settings": {
    "restoreLastProject": true,
    "autoSnapshot": true,
    "confirmUnload": true,
    "autoRecovery": true
  },
  "recovery": {
    "lastStartupAt": "ISO-8601-or-null",
    "lastShutdownAt": "ISO-8601-or-null",
    "lastCrashAt": "ISO-8601-or-null",
    "lastRecoveryAt": "ISO-8601-or-null",
    "lastShutdownClean": false,
    "crashCount": 0,
    "needsRecovery": false
  },
  "activeProjectId": "uuid-or-null",
  "updatedAt": "ISO-8601"
}
```

Limits: 100 projects, 250 resources/project, 10 snapshots/project, 100 tabs per
snapshot, 250 parked tabs, 30 recent-resource entries. URL length is capped at
4096 characters. Name/description lengths are capped at 80/400 characters.

## Project

```json
{
  "id": "uuid",
  "name": "SendRight AI",
  "description": "Client SaaS workspace",
  "icon": "🚀",
  "color": "teal",
  "workspaceId": "zen-workspace-uuid-or-null",
  "defaultIdentityId": "identity-uuid-or-null",
  "createdAt": "ISO-8601",
  "updatedAt": "ISO-8601",
  "lastOpenedAt": "ISO-8601"
}
```

- `id` is DEVSPACE-owned and never changes.
- `workspaceId` is the only bridge to Zen. It is set to `null` if the workspace
  disappears; the metadata is not deleted.
- `defaultIdentityId` references the DEVSPACE identity record, whose
  `containerId` is the Firefox user-context ID.
- `icon` is a short emoji/character string; `color` is an ID from the fixed
  palette.

## Identity

```json
{
  "id": "uuid",
  "name": "Client",
  "icon": "briefcase",
  "color": "blue",
  "containerId": 4,
  "createdAt": "ISO-8601",
  "updatedAt": "ISO-8601"
}
```

This record is presentation/reference metadata only. Firefox's
`ContextualIdentityService` is the source of truth for the container name, icon,
color, tabs, and site-data lifecycle. On every synchronization, removed
containers are dropped from this list and dangling default/resource references
are cleared. No cookie, token, credential, or password is stored here.

Containers provide **site-data isolation**, not independent browser profiles.

## Resource

```json
{
  "id": "uuid",
  "projectId": "project-uuid",
  "name": "Production deployment",
  "url": "https://vercel.com/team/project",
  "category": "deployment",
  "icon": "",
  "identityId": "identity-uuid-or-null",
  "pinned": true,
  "sortOrder": 0,
  "createdAt": "ISO-8601",
  "updatedAt": "ISO-8601"
}
```

Categories: `source-code`, `deployment`, `database`, `local-development`,
`documentation`, `api-tools`, `ai-tools`, `other`.

URL rules:
- `http` or `https` only.
- scheme-less input is accepted only for local hosts (`localhost`, `*.localhost`,
  loopback, `0.0.0.0`, `host.docker.internal`).
- embedded username/password is rejected.
- URLs with common token/credential query keys are rejected.
- fragments containing token patterns are rejected.
- `javascript:`, `data:`, `file:`, `about:`, `blob:`, `chrome:`, and similar
  schemes are rejected.

## Session snapshot

```json
{
  "id": "uuid",
  "projectId": "project-uuid",
  "workspaceId": "zen-workspace-uuid",
  "tabs": [
    {
      "url": "https://example.com/docs",
      "title": "Docs",
      "pinned": false,
      "userContextId": 4,
      "active": true
    }
  ],
  "activeTabIndex": 0,
  "createdAt": "ISO-8601",
  "updatedAt": "ISO-8601"
}
```

Snapshot URLs are sanitized:
- only HTTP(S)
- URL credentials are removed by rejection
- known sensitive query keys are deleted
- fragments are removed
- non-web/internal pages are skipped

No form data, cookies, history, passwords, localStorage, or browser session data
is saved. Snapshots are hints layered beside—not instead of—Firefox's native
session restoration.

## Parked tab

```json
{
  "id": "uuid",
  "projectId": "project-uuid",
  "url": "https://example.com",
  "title": "Example",
  "pinned": false,
  "userContextId": 4,
  "createdAt": "ISO-8601"
}
```

Parking closes the tab and stores the sanitized URL/identity. It does not free
memory from the rest of the project automatically.

## Recent resource

```json
{
  "id": "resource-uuid",
  "projectId": "project-uuid",
  "openedAt": "ISO-8601"
}
```

References are repaired on load; a recent entry is dropped if its resource no
longer exists.

## AI settings (separate file)

The browser-agent preferences live in `<profile>/devspace/ai/settings.json`,
outside the project state file. See `DEVSPACE_AI_SETTINGS.md` for the full
contract.

```json
{
  "version": 2,
  "engine": "claude-code",
  "approvalMode": "ask",
  "panelWidth": 360,
  "sitePolicies": [],
  "allowedDomains": [],
  "models": { "claude-code": "sonnet" },
  "reasoning": { "claude-code": "high" },
  "limits": {
    "maxToolCalls": 80,
    "taskTimeoutMinutes": 15,
    "maxModelTurns": 40,
    "batchMaxSteps": 40,
    "parallelReadUrls": 4,
    "parallelReadConcurrency": 3
  },
  "providers": {
    "paths": {},
    "disabled": [],
    "custom": []
  }
}
```

- Each limit has a hard ceiling in both the controller and harness. Invalid
  values are clamped; unknown fields, providers, paths, and custom entries are
  dropped.
- Provider IDs, model names, and reasoning levels are length/character bounded.
  Custom commands are split into an executable plus arguments and never passed
  through a shell.
- Site policies persist only non-session entries. Secrets and typed page values
  are never stored in this file.
- The legacy `acp-engines.json` is still read for compatibility; new custom
  engines are stored under `providers.custom`.

## Migration and validation

- `normalizeState()` validates the complete object.
- Invalid/unsafe resources and dangling snapshots are dropped individually.
- Duplicate workspace mappings keep the first project and detach the rest.
- Unknown properties are discarded.
- ID and reference lengths are capped.
- `schemaVersion` is written on every save.
- Version 1 and unversioned files are normalized into schema 2. The raw
  pre-migration file is preserved as
  `state.pre-migration-v<version>-<timestamp>.json`.
- A corrupt primary file is copied to a timestamped `.corrupt` file, then the
  backup is used.
- The startup marker is written immediately (`lastShutdownClean: false`). A
  normal `quit-application-granted` marks it clean. A missing clean marker on
  the next startup increments `crashCount` and schedules a recovery snapshot.
- A file with a schema version newer than the running build is loaded
  read-only. The primary file is not overwritten, and import/reset/restore
  actions are blocked until the browser is updated.
- Export writes `{ format: "devspace-state", schemaVersion, exportedAt, state }`
  and omits runtime recovery metadata.
- Import validates through `normalizeState`, backs up the current metadata,
  remaps workspace references by name, creates missing container identities,
  and remaps snapshot/parked-tab container IDs.
- When future schema versions are introduced, add an ordered migration step
  before normalization; never silently reinterpret a newer file.

## Deletion semantics

| Delete | Effects |
| --- | --- |
| Resource | Removes DEVSPACE URL metadata only; cookies/site data untouched |
| Project | Removes project/resources/snapshots/parked entries; optionally removes linked Zen workspace and its tabs; browser history/bookmarks/cookies untouched |
| Identity | Deletes the container through Firefox; closes its tabs after confirmation; deletes container site data; other identities remain |
| Parked tab | Forgets the restore entry only; no browser data exists for it because the tab was closed |
| Snapshot | Removes snapshot metadata only; current tabs remain |

## No secrets invariant

DEVSPACE metadata may contain URLs and page titles. It must not contain:
- passwords or password-manager data
- raw cookies or session cookies
- OAuth/API tokens in URLs
- private keys or credentials
- form values or browser session blobs

Resource forms display this policy; validation enforces it for URLs.
