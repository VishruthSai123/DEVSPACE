/* This Source Code Form is subject to the terms of the Mozilla Public
 * License, v. 2.0. If a copy of the MPL was not distributed with this
 * file, You can obtain one at http://mozilla.org/MPL/2.0/. */

// Run with: npm run test:devspace
// This file is excluded from the browser mochitest manifest. It tests the pure
// validation and normalization layer without requiring a Gecko build.

import assert from "node:assert/strict";
import test from "node:test";

import {
  DEVSPACE_SCHEMA_VERSION,
  groupDuplicateTabs,
  normalizeRecovery,
  normalizeSettings,
  normalizeState,
  sanitizeSnapshotUrl,
  sortResources,
  validateResourceUrl,
} from "../../src/zen/devspace/DevSpaceUtils.sys.mjs";

test("accepts ordinary HTTPS resources", () => {
  assert.deepEqual(validateResourceUrl(" https://github.com/zen-browser "), {
    ok: true,
    url: "https://github.com/zen-browser",
  });
});

test("prefixes local development addresses with http", () => {
  assert.deepEqual(validateResourceUrl("localhost:3000/app"), {
    ok: true,
    url: "http://localhost:3000/app",
  });
  assert.deepEqual(validateResourceUrl("127.0.0.1:5173"), {
    ok: true,
    url: "http://127.0.0.1:5173/",
  });
});

test("does not silently turn arbitrary bare domains into HTTP URLs", () => {
  assert.equal(validateResourceUrl("example.com").ok, false);
  assert.equal(validateResourceUrl("intranet/app").ok, false);
});

test("rejects non-web and script schemes", () => {
  for (const url of [
    "javascript:alert(1)",
    "data:text/html,<h1>hi</h1>",
    "file:///C:/secrets.txt",
    "about:config",
    "vbscript:msgbox(1)",
  ]) {
    assert.equal(validateResourceUrl(url).ok, false, url);
  }
});

test("rejects credentials and access tokens in resource URLs", () => {
  assert.equal(
    validateResourceUrl("https://user:pass@example.com/private").ok,
    false
  );
  assert.equal(
    validateResourceUrl("https://example.com/callback?access_token=secret").ok,
    false
  );
  assert.equal(
    validateResourceUrl("https://example.com/#access_token=secret").ok,
    false
  );
});

test("snapshot sanitization removes query credentials, fragments and internal pages", () => {
  assert.equal(
    sanitizeSnapshotUrl(
      "https://example.com/callback?code=secret&state=ok#access_token=secret"
    ),
    "https://example.com/callback?state=ok"
  );
  assert.equal(sanitizeSnapshotUrl("about:newtab"), null);
  assert.equal(sanitizeSnapshotUrl("javascript:alert(1)"), null);
});

test("normalization drops unsafe resources and dangling references", () => {
  const { state, dropped } = normalizeState({
    schemaVersion: 1,
    projects: [
      {
        id: "project-a",
        name: "Aurel",
        workspaceId: "workspace-a",
        defaultIdentityId: "missing-identity",
      },
      {
        id: "project-b",
        name: "Duplicate workspace",
        workspaceId: "workspace-a",
      },
    ],
    identities: [
      {
        id: "identity-a",
        containerId: 4,
        name: "Client",
        icon: "briefcase",
        color: "blue",
      },
    ],
    resources: [
      {
        id: "safe",
        projectId: "project-a",
        name: "Docs",
        url: "https://example.com/docs",
        category: "documentation",
        pinned: true,
      },
      {
        id: "unsafe",
        projectId: "project-a",
        name: "Bad",
        url: "javascript:alert(1)",
        category: "other",
      },
      {
        id: "dangling",
        projectId: "missing-project",
        name: "Bad project",
        url: "https://example.com/",
        category: "other",
      },
    ],
  });
  assert.equal(state.projects.length, 2);
  assert.equal(state.projects[1].workspaceId, null);
  assert.equal(state.projects[0].defaultIdentityId, null);
  assert.equal(state.resources.length, 1);
  assert.equal(state.resources[0].id, "safe");
  assert.equal(dropped.resources, 2);
});

test("pinned resources sort before unpinned resources", () => {
  const sorted = sortResources([
    { name: "B", pinned: false, sortOrder: 0 },
    { name: "A", pinned: true, sortOrder: 1 },
    { name: "C", pinned: false, sortOrder: 2 },
  ]);
  assert.deepEqual(
    sorted.map(item => item.name),
    ["A", "B", "C"]
  );
});

test("duplicate tab detection ignores URL fragments", () => {
  const groups = groupDuplicateTabs([
    { tab: 1, url: "https://example.com/a#one" },
    { tab: 2, url: "https://example.com/a#two" },
    { tab: 3, url: "https://example.com/b" },
    { tab: 4, url: "about:blank" },
  ]);
  assert.equal(groups.length, 1);
  assert.equal(groups[0].length, 2);
});

test("duplicate tab detection keeps different identities separate", () => {
  const groups = groupDuplicateTabs([
    { tab: 1, url: "https://example.com/a", userContextId: 1 },
    { tab: 2, url: "https://example.com/a", userContextId: 2 },
    { tab: 3, url: "https://example.com/a", userContextId: 1 },
  ]);
  assert.equal(groups.length, 1);
  assert.equal(groups[0].length, 2);
  assert.equal(groups[0][0].userContextId, 1);
});

test("schema v1 state migrates to the current schema with recovery defaults", () => {
  const result = normalizeState({
    schemaVersion: 1,
    projects: [{ id: "project-a", name: "Migration", workspaceId: null }],
    settings: { autoSnapshot: false },
    recovery: { lastShutdownClean: false, crashCount: 3 },
  });
  assert.equal(result.state.schemaVersion, DEVSPACE_SCHEMA_VERSION);
  assert.equal(result.migratedFrom, 1);
  assert.equal(result.state.settings.autoSnapshot, false);
  assert.equal(result.state.settings.autoRecovery, true);
  assert.equal(result.state.recovery.lastShutdownClean, false);
  assert.equal(result.state.recovery.crashCount, 3);
  assert.equal(result.state.recovery.needsRecovery, false);
});

test("legacy state without a schema version is treated as schema zero", () => {
  const result = normalizeState({
    projects: [{ id: "project-a", name: "Legacy", workspaceId: null }],
  });
  assert.equal(result.state.schemaVersion, DEVSPACE_SCHEMA_VERSION);
  assert.equal(result.migratedFrom, 0);
});

test("newer schema versions are marked read-only instead of migrated", () => {
  const result = normalizeState({
    schemaVersion: 99,
    projects: [{ id: "future-project", name: "Future" }],
  });
  assert.equal(result.futureVersion, true);
  assert.equal(result.migratedFrom, null);
  assert.equal(result.state.projects.length, 1);
});

test("recovery normalization clamps counters and rejects unsafe timestamps", () => {
  const recovery = normalizeRecovery({
    crashCount: -4,
    needsRecovery: 1,
    lastShutdownClean: false,
    lastStartupAt: "not-a-date",
    lastCrashAt: "2026-12-12T00:00:00.000Z",
  });
  assert.equal(recovery.crashCount, 0);
  assert.equal(recovery.needsRecovery, true);
  assert.equal(recovery.lastShutdownClean, false);
  assert.equal(recovery.lastStartupAt, null);
  assert.equal(recovery.lastCrashAt, "2026-12-12T00:00:00.000Z");
});

test("auto recovery defaults on and can be disabled", () => {
  assert.equal(normalizeSettings({}).autoRecovery, true);
  assert.equal(normalizeSettings({ autoRecovery: false }).autoRecovery, false);
  assert.equal(normalizeSettings({ autoRecovery: "yes" }).autoRecovery, true);
  assert.equal(normalizeSettings({}).showHomeOnNewTab, true);
  assert.equal(
    normalizeSettings({ showHomeOnNewTab: false }).showHomeOnNewTab,
    false
  );
});

test("archived projects keep metadata and never become the active project", () => {
  const result = normalizeState({
    projects: [
      {
        id: "archived-project",
        name: "Archived",
        workspaceId: null,
        archivedAt: "2026-12-15T12:00:00.000Z",
      },
      {
        id: "active-project",
        name: "Active",
        workspaceId: "workspace-a",
      },
    ],
    activeProjectId: "archived-project",
  });
  const archived = result.state.projects.find(
    project => project.id === "archived-project"
  );
  assert.equal(archived.archivedAt, "2026-12-15T12:00:00.000Z");
  assert.equal(result.state.activeProjectId, "active-project");
});

test("duplicate workspace mappings archive the duplicate instead of leaving a ghost", () => {
  const result = normalizeState({
    projects: [
      { id: "first", name: "First", workspaceId: "workspace-a" },
      { id: "duplicate", name: "Duplicate", workspaceId: "workspace-a" },
    ],
  });
  const duplicate = result.state.projects.find(
    project => project.id === "duplicate"
  );
  assert.equal(duplicate.workspaceId, null);
  assert.ok(duplicate.archivedAt);
  assert.equal(
    result.state.activeProjectId,
    "first",
    "The active project stays on the live workspace mapping"
  );
});
